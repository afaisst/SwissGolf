#!/usr/bin/perl
# SwissGolf - host helper for playing together on the same Wi-Fi.
#
# A page in a browser cannot accept connections from other computers, so one computer runs this small program. It
#   1. hands out the game files, so the others only open an address in their browser (nothing to install), and
#   2. passes the players' shots and scores on to each other.
# Nothing goes to the internet. Only the game's own folders are served (never .git, tmp, ...).
#
# Start it with start_wifi_game.command (double-click) or:  perl multiplayer/host.pl [port] [--no-browser]
# It needs only Perl with its standard modules, which is part of macOS and Linux. On Windows, start_wifi_game.bat runs host.cs
# instead, the same program in C#: whatever is changed here has to be changed there too.
#
# --- messages (one per line, "type<TAB>payload"), POST /mp/send?id=<token> ---
#   p ping · j join {json} · l leave · k kick <pid> · u set-up {json} (host) · go start (host) · end back to the lobby (host)
#   r course loaded · s <current player> <hole over> <new hole> {json} the whole round, sent when a turn ends
#   f <player> <cart he drives or -> [cart x,z,yaw] [player x,z,yaw] {json} live picture, from everybody all the time
#   g <player> <cart> get in · o <player> get out · e {json} sound / message / hit · q {json} request to whoever is in control
#   v {json} weather, wind, clock (host) · w save the round now
#   saved rounds, in the lobby: load <id> (host, no id: back to a new round) · x <id> delete (host) · a <seat> that is me
# --- server-sent events, GET /mp/events?id=<token> ---   room · s · c (control moved) · g (who sits where) · f · e · q · v · no · dup · saved
# Everybody walks and drives by themselves, but only one browser may hit at a time: the one "in control" (room.ctl). Only its
# s and e messages are accepted. Cart seats are given out here, so two players can never take the same one; the first in a cart drives.
use strict;
use warnings;
use FindBin;
use IO::Select;
use IO::Socket::INET;
use JSON::PP;
use Socket qw(IPPROTO_TCP TCP_NODELAY);
use Time::HiRes qw(time);

$| = 1;
$SIG{PIPE} = 'IGNORE';
my $ROOT = "$FindBin::Bin/..";
my ($want) = grep { /^\d+$/ } @ARGV;
my $NO_BROWSER = grep { $_ eq '--no-browser' } @ARGV;
my $J = JSON::PP->new->utf8->canonical->allow_nonref;
my %TYPE = (html => 'text/html; charset=utf-8', js => 'text/javascript; charset=utf-8', css => 'text/css; charset=utf-8', json => 'application/json',
  png => 'image/png', jpg => 'image/jpeg', svg => 'image/svg+xml', txt => 'text/plain; charset=utf-8');
my ($GRACE, $LOBBY_GRACE, $SILENT, $MAX_PLAYERS) = (6, 20, 90, 4);   # seconds without a connection until a player counts as away

# ---------- listen ----------
my ($listen, $PORT);
for my $p ($want ? ($want) : (8000 .. 8010)) {
  $listen = IO::Socket::INET->new(LocalAddr => '0.0.0.0', LocalPort => $p, Proto => 'tcp', Listen => 64, ReuseAddr => 1) or next;
  $PORT = $p; last;
}
die "Could not open a network port" . ($want ? " ($want)" : ' (8000-8010)') . ". Is another copy of this program running?\n" unless $listen;
$listen->blocking(0);

# this computer's addresses, Wi-Fi / Ethernet first (a VPN's address is no use to the others)
sub addresses {
  my $txt = `ifconfig 2>/dev/null` || `ip -4 addr 2>/dev/null` || '';
  my ($if, @a) = ('');
  for (split /\n/, $txt) {
    $if = $1 if /^(?:\d+:\s*)?([a-z][\w.-]*):/i;
    next unless /\binet (?:addr:)?(\d+\.\d+\.\d+\.\d+)/;
    my $ip = $1; next if $ip =~ /^(127|169\.254)\./;
    push @a, [($if =~ /^(en|eth|wl)/ ? 0 : 1), scalar @a, $ip];
  }
  return map { $_->[2] } sort { $a->[0] <=> $b->[0] || $a->[1] <=> $b->[1] } @a;
}
my @ADDR = addresses();

# ---------- the room ----------
my %R = (phase => 'lobby', rid => 0, n => 0, ctl => 0, cur => 0, over => 0, state => undef, setup => {}, pid => 0, players => [], seats => [[], [], [], []], carts => [], pos => [], file => '', load => undef);
my %C;      # fileno -> connection { s, in, out, es (token of an event stream), local, close }
my $sel_r = IO::Select->new($listen);

sub stream_of { my $id = shift; for (values %C) { return $_ if defined $_->{es} && $_->{es} eq $id && !$_->{close} } return }
sub player { my $id = shift; my ($p) = grep { $_->{id} eq $id } @{$R{players}}; return $p }
sub index_of { my $p = shift; my ($i) = grep { $R{players}[$_] == $p } 0 .. $#{$R{players}}; return $i // -1 }
sub by_pid { my $pid = shift; my ($p) = grep { $_->{pid} == $pid } @{$R{players}}; return $p }
# the host: whoever sits at the computer that runs this program, otherwise the first player
sub host { my ($h) = grep { $_->{local} } @{$R{players}}; return $h || $R{players}[0] }
# who controls player number $i: the player - or, while they are away, the host (or the first one who is there)
sub control_for {
  my $p = $R{players}[shift] or return 0; my $h = host();
  return $p->{pid} if $p->{online};
  return $h->{pid} if $h && $h->{online};
  my ($o) = grep { $_->{online} } @{$R{players}};
  return $o ? $o->{pid} : $p->{pid};
}
sub event { my ($c, $type, $json) = @_; $c->{out} .= "event: $type\ndata: $json\n\n" }
sub others { my ($p, $type, $json, $max) = @_; for (values %C) { next if !defined $_->{es} || ($p && $_->{es} eq $p->{id}) || ($max && length $_->{out} > $max); event($_, $type, $json) } }
sub room_for {
  my $id = shift; my $p = player($id); my $h = host();
  return $J->encode({ phase => $R{phase}, rid => $R{rid}, ctl => $R{ctl}, n => $R{n}, setup => $R{setup}, you => $p ? $p->{pid} : 0, host => $h ? $h->{pid} : 0,
    port => $PORT, addr => \@ADDR, saves_for($p, $h, $id), players => [map { my $q = $_; +{ map { $_ => $q->{$_} } grep { defined $q->{$_} } qw(pid name color sex tee cart clubRef clubM clubF online ready seat) } } @{$R{players}}] });
}
sub room { for (values %C) { event($_, 'room', room_for($_->{es})) if defined $_->{es} } }
sub seats_json { my $l = sub { '[' . join(',', map { $_ // 'null' } @_) . ']' }; return '{"occ":' . $J->encode($R{seats}) . ',"carts":' . $l->(@{$R{carts}}[0 .. 3]) . ',"pos":' . $l->(@{$R{pos}}[0 .. 3]) . '}' }
sub seats { my $j = seats_json(); for (values %C) { event($_, 'g', $j) if defined $_->{es} } }
sub get_out { my $i = shift; my $n = 0; for my $c (@{$R{seats}}) { my @k = grep { $_ != $i } @$c; $n++ if @k != @$c; $c = \@k } return $n }
sub clear_seats { @R{qw(seats carts pos)} = ([[], [], [], []], [], []) }
sub state_json { my $full = shift; return qq({"ctl":$R{ctl},"n":$R{n},"over":$R{over}) . ($full ? qq(,"st":$R{state},"seats":) . seats_json() : '') . '}' }

my @COLORS = qw(red blue yellow purple);
sub num { my ($v, $lo, $hi) = @_; return (defined $v && !ref $v && $v =~ /^-?\d+(\.\d+)?$/ && $v >= $lo && $v <= $hi) ? $v + 0 : undef }
sub set_player {
  my ($p, $d) = @_;
  my $n = defined $d->{name} && !ref $d->{name} ? uc $d->{name} : ''; $n =~ s/[^\p{L}\p{N} .\-]//g; $n = substr $n, 0, 6; $n =~ s/^\s+|\s+$//g;
  $p->{name} = length $n ? $n : 'P' . $p->{pid};
  my %taken = map { $_->{color} => 1 } grep { $_ != $p && $_->{color} } @{$R{players}};
  my ($c) = grep { !$taken{$_} } ((grep { $_ eq ($d->{color} // '') } @COLORS), ($p->{color} ? $p->{color} : ()), @COLORS);
  $p->{color} = $c;
  $p->{sex} = ($d->{sex} // '') eq 'f' ? 'f' : 'm';
  my @tees = $p->{sex} eq 'f' ? qw(red blue) : qw(yellow white);
  ($p->{tee}) = ((grep { $_ eq ($d->{tee} // '') } @tees), $tees[0]);
  # golf cart 1-4, two players at most in each; without a wish (or if it is full) they keep theirs or get one of their own
  my %in; $in{$_->{cart}}++ for grep { $_ != $p && $_->{cart} } @{$R{players}};
  my $wish = num($d->{cart}, 1, 4);
  ($p->{cart}) = ((grep { ($in{$_} // 0) < 2 } grep { defined && /^[1-4]$/ } $wish, $p->{cart}), grep { !$in{$_} } 1 .. 4);
  $p->{clubRef} = ($d->{clubRef} // '') =~ /^([A-Z0-9]{2})$/ ? $1 : undef;
  $p->{clubM} = num($d->{clubM}, 10, 400); $p->{clubF} = num($d->{clubF}, 0.5, 1.5);
}
sub hand_over {     # the browser in control went away: the round goes on from the last finished turn
  my $new = control_for($R{cur}); return if $new == $R{ctl};
  $R{ctl} = $new; others(undef, 'c', state_json()); room();
}
sub to_lobby { save_round(); clear_seats(); delete $_->{seat} for @{$R{players}}; $R{load} = undef; $R{file} = ''; list_saves(); @R{qw(phase state n ctl cur over)} = ('lobby', undef, 0, 0, 0, 0); $R{players} = [grep { $_->{online} } @{$R{players}}]; $_->{ready} = 0 for @{$R{players}} }

# ---------- saved rounds ----------
# A round is written to multiplayer/saved after every turn, so it can go on another day, or after this program was closed.
# Each file has two lines: who plays, where and with which settings - and the state of the round as the browsers sent it.
my $DIR = "$FindBin::Bin/saved"; my $KEEP = 10; my @SAVES; my $warned = 0;
sub list_saves {
  @SAVES = ();
  for my $f (reverse sort glob(quotemeta($DIR) . '/*.save')) {
    my ($id) = $f =~ m{([\d-]+)\.save$} or next;
    my ($m, $raw) = read_save($id) or next; my $st = eval { $J->decode($raw) }; next unless ref $st eq 'HASH' && ref $st->{players} eq 'ARRAY';
    push @SAVES, { id => $id, date => $m->{date}, course => $m->{setup}{course}, hole => $st->{hole}, over => $st->{over} ? 1 : 0,
      players => [map { { name => $_->{name}, color => $_->{color}, scores => $_->{scores}, strokes => $_->{strokes} } } @{$st->{players}}] };
  }
  unlink "$DIR/$_->{id}.save" for splice @SAVES, $KEEP < @SAVES ? $KEEP : scalar @SAVES;
}
sub read_save {
  my $id = shift; open my $fh, '<:raw', "$DIR/$id.save" or return; my ($meta, $raw) = <$fh>; close $fh; return unless defined $raw; chomp $raw;
  my $m = eval { $J->decode($meta) };
  return unless ref $m eq 'HASH' && ref $m->{setup} eq 'HASH' && ref $m->{players} eq 'ARRAY' && @{$m->{players}} && @{$m->{players}} <= $MAX_PLAYERS;
  return ($m, $raw);
}
sub save_round {     # true if the round is on the disk
  return 0 unless $R{phase} eq 'play' && defined $R{state} && $R{file};
  my $st = eval { $J->decode($R{state}) }; return 0 unless ref $st eq 'HASH' && ref $st->{players} eq 'ARRAY';
  my $file = "$DIR/$R{file}.save";
  if ($st->{done}) { unlink $file; return 1 }                                                       # played to the end: nothing to continue
  return 1 unless -e $file || grep { $_->{strokes} || %{$_->{scores} || {}} } @{$st->{players}};      # nobody has hit a ball yet
  my $meta = $J->encode({ v => 1, date => int(time), setup => $R{setup}, cur => $R{cur}, over => $R{over}, seats => $J->decode(seats_json()),
    players => [map { my $q = $_; +{ map { $_ => $q->{$_} } grep { defined $q->{$_} } qw(name color sex tee cart clubRef clubM clubF) } } @{$R{players}}] });
  mkdir $DIR unless -d $DIR;
  my $fh; my $ok = open($fh, '>:raw', "$file.new") && print({$fh} "$meta\n$R{state}\n") && close($fh) && rename("$file.new", $file);
  if (!$ok && !$warned) { $warned = 1; print "  The round could not be saved in $DIR: $!\n" }
  return $ok ? 1 : 0;
}
# the saved rounds, for the host - or for the computer this program runs on before anybody has joined there
sub saves_for {
  my ($p, $h, $id) = @_; return if $R{phase} ne 'lobby';
  my $c = stream_of($id); my $mine = $p ? $p == $h : $c && $c->{local} && !($h && $h->{local});
  return (($R{load} ? (load => $R{load}{card}) : ()), ($mine && @SAVES ? (saves => \@SAVES) : ()));
}
sub find_seats {     # whoever has the name of somebody in the saved round is that player
  my $l = $R{load} or return; my @n = map { $_->{name} // '' } @{$l->{meta}{players}};
  for my $p (@{$R{players}}) {
    next if defined $p->{seat};
    ($p->{seat}) = grep { my $i = $_; $n[$i] eq $p->{name} && !grep { defined $_->{seat} && $_->{seat} == $i } @{$R{players}} } 0 .. $#n;
    delete $p->{seat} unless defined $p->{seat};
  }
}
sub continue_round {
  my $l = $R{load}; my $m = $l->{meta}; my @seated;
  for my $i (0 .. $#{$m->{players}}) {      # everybody gets their old player back; who is not here counts as away
    my ($p) = grep { defined $_->{seat} && $_->{seat} == $i } @{$R{players}};
    $p ||= { id => '-', pid => ++$R{pid}, local => 0, online => 0, left => 1 };
    delete @$p{qw(clubRef clubM clubF seat)}; $p->{ready} = 0;
    $p->{$_} = $m->{players}[$i]{$_} for grep { defined $m->{players}[$i]{$_} } qw(name color sex tee cart clubRef clubM clubF);
    push @seated, $p;
  }
  my $s = ref $m->{seats} eq 'HASH' ? $m->{seats} : {}; my $st = $J->decode($l->{raw}); clear_seats();
  $R{carts} = [map { ref $_ eq 'ARRAY' ? $J->encode($_) : undef } @{$s->{carts} || []}[0 .. 3]];
  my @pos = @{$s->{pos} || []}[0 .. 3];
  for my $c (0 .. 3) {                       # nobody sits in a cart at first: they stand next to it
    my $q = $s->{carts}[$c] || do { my $k = $st->{carts}[$c]; $k ? [$k->{x}, $k->{z}, $k->{yaw}] : undef } or next; my $side = 1;
    for my $i (@{($s->{occ} || [])->[$c] || []}) { $pos[$i] = [$q->[0] - $side * 1.3 * cos($q->[2]), $q->[1] + $side * 1.3 * sin($q->[2]), $q->[2]]; $side = -1 }
  }
  $R{pos} = [map { ref $_ eq 'ARRAY' ? $J->encode($_) : undef } @pos];
  @R{qw(phase n cur over state setup file load players)} = ('play', 1, $m->{cur} || 0, $m->{over} ? 1 : 0, $l->{raw}, $m->{setup}, $l->{card}{id}, undef, \@seated);
  $R{rid}++; $R{ctl} = control_for($R{cur});
  others(undef, 's', state_json(1)); room();                            # (first the state: with the room message the browsers start)
}
list_saves();
for my $sig (qw(INT TERM HUP)) { $SIG{$sig} = sub { save_round(); exit 0 } }

sub message {
  my ($id, $local, $line) = @_;
  my ($t, $arg) = split /\t/, $line, 2; $arg //= '';
  my $p = player($id); $p->{seen} = time if $p;
  my $h = host(); my $is_host = $p && $h && $p == $h;
  if ($t eq 'p') { return }
  if ($t eq 'j') {
    my $d = eval { $J->decode($arg) }; return unless ref $d eq 'HASH';
    if (!$p && $R{phase} eq 'play') {                    # a round is on: only somebody who was away can take their seat again
      my $n = uc($d->{name} // '');
      ($p) = grep { !$_->{online} && $_->{name} eq $n } @{$R{players}};
      my $c = stream_of($id); if (!$p) { event($c, 'no', '"playing"') if $c; return }
      @$p{qw(id local)} = ($id, $local);
    } elsif (!$p) {
      my $c = stream_of($id); if (@{$R{players}} >= $MAX_PLAYERS) { event($c, 'no', '"full"') if $c; return }
      $p = { id => $id, pid => ++$R{pid}, local => $local, ready => 0 }; push @{$R{players}}, $p;
    }
    set_player($p, $d) if $R{phase} eq 'lobby';
    if ($R{phase} eq 'lobby') { delete $p->{seat} if $R{load} && defined $p->{seat} && ($R{load}{meta}{players}[$p->{seat}]{name} // '') ne $p->{name}; find_seats() }
    @$p{qw(online left seen)} = (1, 0, time); room(); return;
  }
  return unless $p;
  if ($t eq 'l') {
    if ($R{phase} eq 'lobby') { $R{players} = [grep { $_ != $p } @{$R{players}}] } else { @$p{qw(online left ready)} = (0, 1, 0); seats() if get_out(index_of($p)) }
    room(); return;
  }
  if ($R{phase} eq 'lobby') {
    if ($t eq 'a') {                                      # "that's me": take a place in the saved round
      return unless $R{load} && $arg =~ /^[0-3]$/ && $R{load}{meta}{players}[$arg] && !grep { $_ != $p && defined $_->{seat} && $_->{seat} == $arg } @{$R{players}};
      $p->{seat} = $arg + 0; $p->{name} = $R{load}{meta}{players}[$arg]{name}; return room();
    }
    return unless $is_host;
    if ($t eq 'load') {
      $R{load} = undef; delete $_->{seat} for @{$R{players}};
      my ($card) = grep { $_->{id} eq $arg } @SAVES;
      if ($card && (my ($m, $raw) = read_save($card->{id}))) { $R{load} = { card => $card, meta => $m, raw => $raw }; find_seats() }
      return room();
    }
    if ($t eq 'x') { if (grep { $_->{id} eq $arg } @SAVES) { unlink "$DIR/$arg.save"; $R{load} = undef if $R{load} && $R{load}{card}{id} eq $arg; list_saves(); room() } return }
    if ($t eq 'u') { my $d = eval { $J->decode($arg) }; if (ref $d eq 'HASH' && length $arg < 2000) { $R{setup} = $d; room() } }
    elsif ($t eq 'k') { $R{players} = [grep { $_ == $p || $_->{pid} != ($arg =~ /^\d+$/ ? $arg : 0) } @{$R{players}}]; room() }
    elsif ($t eq 'go' && $R{load}) { continue_round() if defined $p->{seat} }
    elsif ($t eq 'go') {
      $R{players} = [grep { $_->{online} } @{$R{players}}]; return room() if @{$R{players}} < 2;
      clear_seats(); @R{qw(phase n cur over state)} = ('play', 0, 0, 0, undef); $R{rid}++; $_->{ready} = 0 for @{$R{players}};
      my @d = localtime; $R{file} = sprintf '%04d%02d%02d-%02d%02d%02d', $d[5] + 1900, $d[4] + 1, @d[3, 2, 1, 0];
      $R{ctl} = control_for(0); room();
    }
    return;
  }
  # ---- during a round ----
  if ($t eq 'r') { $p->{ready} = 1; room() }
  elsif ($t eq 'w') { my $ok = save_round(); my $c = stream_of($id); event($c, 'saved', $ok) if $c }
  elsif ($t eq 'end') { if ($is_host) { @$p{qw(online left)} = (1, 0); to_lobby(); room() } }
  elsif ($t eq 'v') { others($p, 'v', $arg) if $is_host }
  elsif ($t eq 'q') { my $c = by_pid($R{ctl}); my $s = $c && stream_of($c->{id}); event($s, 'q', qq({"from":$p->{pid},"host":) . ($is_host ? 1 : 0) . qq(,"q":$arg})) if $s }
  elsif ($t eq 'f' || $t eq 'g' || $t eq 'o') {                     # everybody moves themselves (and whoever is in control the current player)
    my ($i, $c, $cp, $pp, $json) = split /\t/, $arg, 5;
    return unless defined $i && $i =~ /^[0-3]$/ && $R{players}[$i] && ($R{players}[$i] == $p || ($p->{pid} == $R{ctl} && $i == $R{cur}));
    if ($t eq 'o') { seats() if get_out($i); return }
    if ($t eq 'g') { my $s = defined $c && $c =~ /^[0-3]$/ ? $R{seats}[$c] : return; if (@$s < 2 && !grep { $_ == $i } @$s) { get_out($i); push @{$R{seats}[$c]}, $i } return seats() }
    return unless defined $json;
    my $pose = qr/^\[-?[\d.]+,-?[\d.]+,-?[\d.]+\]$/;               # where everything is, for somebody who comes back
    $R{pos}[$i] = $pp if $pp =~ $pose;
    $R{carts}[$c] = $cp if $c =~ /^[0-3]$/ && $cp =~ $pose && @{$R{seats}[$c]} && $R{seats}[$c][0] == $i;
    others($p, 'f', $json, 262144);                                 # a slow receiver skips pictures, never turns
  }
  elsif ($p->{pid} == $R{ctl}) {
    if ($t eq 'e') { others($p, 'e', $arg) }
    elsif ($t eq 's') {
      my ($cur, $over, $fresh, $json) = split /\t/, $arg, 4;
      return unless defined $json && $cur =~ /^[0-3]$/ && $R{players}[$cur];
      if ($fresh) { clear_seats(); seats() }                        # everybody stands at the next tee
      @R{qw(cur over state)} = ($cur + 0, $over ? 1 : 0, $json); $R{n}++;
      $R{ctl} = control_for($cur) unless $R{over};                  # hole finished: whoever holed out last leads on to the next one
      others($p, 's', state_json(1)); my $c = stream_of($id); event($c, 's', state_json(0)) if $c;
      save_round();
    }
  }
}

# players come and go
my $ka = 0;
sub tick {
  my $now = time; my $changed = 0;
  for my $p (@{$R{players}}) {
    my $here = !$p->{left} && stream_of($p->{id}) && $now - $p->{seen} < $SILENT;
    if ($here) { delete $p->{gone}; if (!$p->{online}) { $p->{online} = 1; $changed = 1 } }
    else { $p->{gone} //= $now; if ($p->{online} && $now - $p->{gone} > $GRACE) { $p->{online} = 0; $p->{ready} = 0; $changed = 1; seats() if get_out(index_of($p)) } }
  }
  if ($R{phase} eq 'lobby') {
    my @keep = grep { !$_->{gone} || $now - $_->{gone} < $LOBBY_GRACE } @{$R{players}};
    if (@keep != @{$R{players}}) { $R{players} = \@keep; $changed = 1 }
  }
  room() if $changed;
  if ($R{phase} eq 'play') { my $c = by_pid($R{ctl}); hand_over() if (!$c || !$c->{online}) && grep { $_->{online} } @{$R{players}} }
  if ($now - $ka > 10) { $ka = $now; for (values %C) { $_->{out} .= ": still here\n\n" if defined $_->{es} } }
}

# ---------- http ----------
sub reply {
  my ($c, $code, $type, $body, @h) = @_;
  $c->{out} .= join("\r\n", "HTTP/1.1 $code", "Content-Type: $type", 'Content-Length: ' . length($body), 'Cache-Control: no-cache', 'X-Content-Type-Options: nosniff', @h, '', '') . $body;
}
sub request {
  my ($c, $method, $url, $head, $body) = @_;
  my ($path, $query) = split /\?/, $url, 2; $query //= '';
  $path =~ s/%([0-9a-f]{2})/chr hex $1/gie;
  my ($id) = $query =~ /(?:^|&)id=([A-Za-z0-9]{12,40})(?:&|$)/;
  if ($path eq '/mp/info') { return reply($c, '200 OK', $TYPE{json}, $J->encode({ swissgolf => 1, port => $PORT, addr => \@ADDR })) }
  if ($path eq '/mp/events' && $method eq 'GET' && $id) {
    my $old = stream_of($id); if ($old) { event($old, 'dup', '1'); $old->{close} = 1 }
    $c->{es} = $id; my $p = player($id); $p->{seen} = time if $p;
    $c->{out} .= "HTTP/1.1 200 OK\r\nContent-Type: text/event-stream\r\nCache-Control: no-cache\r\nConnection: keep-alive\r\n\r\nretry: 1000\n\n";
    event($c, 'room', room_for($id)); event($c, 's', state_json(1)) if defined $R{state};
    return;
  }
  if ($path eq '/mp/send' && $method eq 'POST' && $id && $head =~ /^X-SwissGolf:/mi) {      # (the header keeps other web sites out)
    for (split /\n/, $body) { s/\r//g; message($id, $c->{local}, $_) if length }
    return reply($c, '200 OK', 'text/plain', '');
  }
  return reply($c, '405 Method Not Allowed', 'text/plain', '') if $method ne 'GET' && $method ne 'HEAD';
  $path = '/index.html' if $path eq '/';
  my $ok = $path =~ m{^/(?:index\.html|(?:css|js|lib|maps|models|textures|docs)/[\w./ -]+\.(\w+))$} && $path !~ m{/\.|//|/topo/};
  my $file = $ROOT . $path;
  return reply($c, '404 Not Found', 'text/plain', "Not found\n") unless $ok && -f $file;
  my ($ext) = $path =~ /\.(\w+)$/; my @st = stat $file; my $tag = qq("$st[9]-$st[7]");
  if ($head =~ /^If-None-Match:\s*\Q$tag\E/mi) { $c->{out} .= "HTTP/1.1 304 Not Modified\r\nETag: $tag\r\nCache-Control: no-cache\r\n\r\n"; return }
  open my $fh, '<:raw', $file or return reply($c, '404 Not Found', 'text/plain', "Not found\n");
  my $data = do { local $/; <$fh> }; close $fh;
  reply($c, '200 OK', $TYPE{lc $ext} || 'application/octet-stream', $data // '', "ETag: $tag");
}
sub parse {
  my $c = shift;
  while (!defined $c->{es} && $c->{in} =~ /\r\n\r\n/) {
    my $end = $+[0]; my $head = substr $c->{in}, 0, $end;
    my ($len) = $head =~ /^Content-Length:\s*(\d+)/mi; $len ||= 0;
    if ($len > 2_000_000) { $c->{close} = 1; $c->{in} = ''; return }
    return if length $c->{in} < $end + $len;
    my $body = substr $c->{in}, $end, $len; $c->{in} = substr $c->{in}, $end + $len;
    my ($m, $u) = $head =~ /^([A-Z]+) (\S+) HTTP/; if (!$m) { $c->{close} = 1; return }
    request($c, $m, $u, $head, $body);
  }
  $c->{close} = 1 if length $c->{in} > 2_100_000 || ($c->{in} !~ /\r\n\r\n/ && length $c->{in} > 65536);
  $c->{in} = '' if defined $c->{es};
}
sub drop { my $c = shift; $sel_r->remove($c->{s}); delete $C{$c->{no}}; close $c->{s} }

my $url = "http://" . ($ADDR[0] // '127.0.0.1') . ":$PORT";
print "\n  SwissGolf - play together on the same Wi-Fi\n  -------------------------------------------\n";
print "  The others open this address in their browser:\n\n      $url\n\n";
print "      (if that does not work: " . join(', ', map { "http://$_:$PORT" } @ADDR[1 .. $#ADDR]) . ")\n\n" if @ADDR > 1;
print "  No network found - connect this computer to the Wi-Fi first.\n\n" unless @ADDR;
print "  On this computer the game opens by itself (http://127.0.0.1:$PORT).\n  Keep this window open while you play. Ctrl-C or closing it ends the game for everybody.\n  The round is saved after every turn, so you can continue it another time.\n\n";
if (!$NO_BROWSER) { my $o = $^O eq 'darwin' ? 'open' : 'xdg-open'; system("$o http://127.0.0.1:$PORT/ >/dev/null 2>&1 &") }

my $last_tick = 0;
while (1) {
  my $w = IO::Select->new(map { $_->{s} } grep { length $_->{out} } values %C);
  my ($rd, $wr) = IO::Select->select($sel_r, $w, undef, 0.5);
  for my $s (@{$rd || []}) {
    if ($s == $listen) {
      while (my $n = $listen->accept) {
        $n->blocking(0); setsockopt $n, IPPROTO_TCP, TCP_NODELAY, 1;
        my ($a, $b) = ($n->peerhost // '', $n->sockhost // '');
        $C{fileno $n} = { s => $n, no => fileno $n, in => '', out => '', local => ($a =~ /^127\./ || $a eq $b) ? 1 : 0 }; $sel_r->add($n);
        last if keys %C > 200;
      }
      next;
    }
    my $c = $C{fileno $s // -1} or next;
    my $k = sysread $s, my $buf, 65536;
    if ($k) { $c->{in} .= $buf; parse($c) }
    elsif (defined $k || !($!{EAGAIN} || $!{EWOULDBLOCK} || $!{EINTR})) { drop($c) }
  }
  # write what can be written now (also what the reads above just produced)
  for my $c (values %C) {
    if (length $c->{out}) {
      my $k = syswrite $c->{s}, $c->{out}, 262144;
      if ($k) { substr($c->{out}, 0, $k) = '' }
      elsif (!($!{EAGAIN} || $!{EWOULDBLOCK} || $!{EINTR})) { drop($c); next }
    }
    drop($c) if ($c->{close} && !length $c->{out}) || length $c->{out} > 50_000_000;
  }
  if (time - $last_tick > 0.5) { $last_tick = time; tick() }
}
