// SwissGolf - host helper for playing together on the same Wi-Fi, for Windows.
//
// The same program as host.pl (which Macs and Linux use, because Windows has no Perl): it hands out the game files and passes
// the players' messages on. THE MESSAGES ARE DESCRIBED AT THE TOP OF host.pl - whatever is changed there has to be changed here
// too. Saved rounds have the same format, so they can be copied between the two.
//
// Nothing has to be installed: start_wifi_game.bat lets Windows PowerShell compile and run this file (Add-Type). That compiler
// knows C# 5 and .NET Framework 4, so no newer language features here. Please keep this file plain ASCII.
using System;
using System.Collections.Generic;
using System.Diagnostics;
using System.Globalization;
using System.IO;
using System.Linq;
using System.Net;
using System.Net.NetworkInformation;
using System.Net.Sockets;
using System.Runtime.InteropServices;
using System.Text;
using System.Text.RegularExpressions;
using System.Threading;

public static class SwissGolfHost {
  const double GRACE = 6, LOBBY_GRACE = 20, SILENT = 90;               // seconds without a connection until a player counts as away
  const int MAX_PLAYERS = 4, KEEP = 10;
  static readonly UTF8Encoding Utf8 = new UTF8Encoding(false);
  static readonly string[] COLORS = { "red", "blue", "yellow", "purple" };
  static readonly Dictionary<string, string> TYPE = new Dictionary<string, string> {
    { "html", "text/html; charset=utf-8" }, { "js", "text/javascript; charset=utf-8" }, { "css", "text/css; charset=utf-8" }, { "json", "application/json" },
    { "png", "image/png" }, { "jpg", "image/jpeg" }, { "svg", "image/svg+xml" }, { "txt", "text/plain; charset=utf-8" } };

  // ---------- JSON ----------
  class Obj : Dictionary<string, object> {
    public object Get(string k) { object v; return TryGetValue(k, out v) ? v : null; }
    public string Str(string k) { object v = Get(k); return v is string ? (string)v : v is double ? Json.Write(v) : ""; }
    public Obj Sub(string k) { return Get(k) as Obj; }
    public List<object> List(string k) { return Get(k) as List<object>; }
    public int Int(string k) { double? d = Num(Get(k), -1e9, 1e9); return d.HasValue ? (int)d.Value : 0; }
    public bool True(string k) { return Truthy(Get(k)); }
  }
  static bool Truthy(object v) { return v is bool ? (bool)v : v is double ? (double)v != 0 : v is string ? (string)v != "" && (string)v != "0" : v != null; }
  static double? Num(object v, double lo, double hi) {
    double d; if (v is double) d = (double)v;
    else if (!(v is string) || !Regex.IsMatch((string)v, @"^-?[0-9]+(\.[0-9]+)?\z") || !double.TryParse((string)v, NumberStyles.Float, CultureInfo.InvariantCulture, out d)) return null;
    return d >= lo && d <= hi ? d : (double?)null;
  }
  class Json {
    readonly string s; int p;
    Json(string t) { s = t; }
    // null if it is not JSON
    public static object Read(string t) { try { Json j = new Json(t); object v = j.Value(0); j.Space(); return j.p == t.Length ? v : null; } catch (FormatException) { return null; } }
    char Next() { if (p >= s.Length) throw new FormatException(); return s[p++]; }
    void Space() { while (p < s.Length && (s[p] == ' ' || s[p] == '\t' || s[p] == '\r' || s[p] == '\n')) p++; }
    object Word(string w, object v) { if (string.CompareOrdinal(s, p, w, 0, w.Length) != 0) throw new FormatException(); p += w.Length; return v; }
    object Value(int depth) {
      if (depth > 100) throw new FormatException();
      Space(); char c = p < s.Length ? s[p] : '\0';
      if (c == '{') {
        Obj o = new Obj(); p++; Space(); if (p < s.Length && s[p] == '}') { p++; return o; }
        for (; ; ) { Space(); string k = Text(); Space(); if (Next() != ':') throw new FormatException(); o[k] = Value(depth + 1); Space(); c = Next(); if (c == '}') return o; if (c != ',') throw new FormatException(); }
      }
      if (c == '[') {
        List<object> l = new List<object>(); p++; Space(); if (p < s.Length && s[p] == ']') { p++; return l; }
        for (; ; ) { l.Add(Value(depth + 1)); Space(); c = Next(); if (c == ']') return l; if (c != ',') throw new FormatException(); }
      }
      if (c == '"') return Text();
      if (c == 't') return Word("true", true);
      if (c == 'f') return Word("false", false);
      if (c == 'n') return Word("null", null);
      int a = p; while (p < s.Length && "+-.eE0123456789".IndexOf(s[p]) >= 0) p++;
      double d; if (a == p || !double.TryParse(s.Substring(a, p - a), NumberStyles.Float, CultureInfo.InvariantCulture, out d)) throw new FormatException();
      return d;
    }
    string Text() {
      if (Next() != '"') throw new FormatException();
      StringBuilder b = new StringBuilder();
      for (; ; ) {
        char c = Next(); if (c == '"') return b.ToString();
        if (c != '\\') { b.Append(c); continue; }
        c = Next(); int i = "bfnrt".IndexOf(c);
        if (i >= 0) b.Append("\b\f\n\r\t"[i]);
        else if (c == 'u') { int u; if (p + 4 > s.Length || !int.TryParse(s.Substring(p, 4), NumberStyles.HexNumber, CultureInfo.InvariantCulture, out u)) throw new FormatException(); b.Append((char)u); p += 4; }
        else b.Append(c);
      }
    }
    public static string Write(object v) { StringBuilder b = new StringBuilder(); Put(b, v); return b.ToString(); }
    static void Put(StringBuilder b, object v) {
      if (v == null) b.Append("null");
      else if (v is bool) b.Append((bool)v ? "true" : "false");
      else if (v is string) {
        b.Append('"');
        foreach (char c in (string)v) { if (c == '"' || c == '\\') b.Append('\\').Append(c); else if (c < ' ' || c == 0x2028 || c == 0x2029) b.Append("\\u").Append(((int)c).ToString("x4")); else b.Append(c); }
        b.Append('"');
      } else if (v is Raw) b.Append(((Raw)v).json ?? "null");
      else if (v is Obj) { int n = 0; b.Append('{'); foreach (KeyValuePair<string, object> k in (Obj)v) { if (n++ > 0) b.Append(','); Put(b, k.Key); b.Append(':'); Put(b, k.Value); } b.Append('}'); }
      else if (v is System.Collections.IEnumerable) { int n = 0; b.Append('['); foreach (object x in (System.Collections.IEnumerable)v) { if (n++ > 0) b.Append(','); Put(b, x); } b.Append(']'); }
      else { double d = Convert.ToDouble(v, CultureInfo.InvariantCulture); b.Append(d == Math.Floor(d) && Math.Abs(d) < 1e15 ? ((long)d).ToString(CultureInfo.InvariantCulture) : d.ToString("R", CultureInfo.InvariantCulture)); }
    }
  }
  class Raw { public string json; public Raw(string j) { json = j; } }         // JSON as it was received

  // ---------- connections ----------
  // One thread reads and one writes for each connection. The room is only touched while holding `room` (the lock).
  class Conn {
    public Socket s; public bool local; public string es; public volatile bool close; public byte[] inb = new byte[65536]; public int len;
    readonly Queue<byte[]> q = new Queue<byte[]>(); long waiting; bool done;
    public long Waiting { get { lock (q) return waiting; } }
    public void Send(byte[] b) { lock (q) { if (done) return; q.Enqueue(b); waiting += b.Length; if (waiting > 50000000) done = true; Monitor.Pulse(q); } }
    public void Send(string t) { Send(Utf8.GetBytes(t)); }
    public void End(bool now) { close = true; lock (q) { if (now) done = true; Monitor.Pulse(q); } }          // after what is still to be sent, or at once
    public void Writer() {
      try {
        for (; ; ) {
          byte[] b;
          lock (q) { while (q.Count == 0 && !done && !close) Monitor.Wait(q); if (done || q.Count == 0) break; b = q.Dequeue(); }
          for (int k = 0; k < b.Length; ) k += s.Send(b, k, b.Length - k, SocketFlags.None);
          lock (q) waiting -= b.Length;
        }
      } catch (SocketException) { } catch (ObjectDisposedException) { }
      lock (q) { done = true; q.Clear(); }
      try { s.Shutdown(SocketShutdown.Both); } catch (SocketException) { } catch (ObjectDisposedException) { }
      s.Close();
    }
    public void Reader() {
      try {
        for (; ; ) {
          if (len == inb.Length) Array.Resize(ref inb, inb.Length * 2);
          int k = s.Receive(inb, len, inb.Length - len, SocketFlags.None); if (k <= 0) break;
          len += k; if (es != null) len = 0; else Parse(this);
          if (close) len = 0;
        }
      } catch (SocketException) { } catch (ObjectDisposedException) { }
      lock (room) conns.Remove(this);
      End(true);
    }
  }
  static readonly object room = new object();
  static readonly List<Conn> conns = new List<Conn>();
  static readonly Stopwatch clock = Stopwatch.StartNew();
  static double Now { get { return clock.Elapsed.TotalSeconds; } }
  static string root, dir; static int port; static List<string> addr = new List<string>(); static volatile bool stop;

  // ---------- the room ----------
  class Player {
    public string id, name, color, sex, tee; public int pid, cart; public string clubRef; public double? clubM, clubF;
    public bool local, online, left, ready; public double seen; public double? gone; public int? seat;
  }
  class Saved { public Obj card, meta; public string raw; }
  static bool play, over, warned; static int rid, n, ctl, cur, lastPid; static string state, file = "";
  static Obj setup = new Obj(); static List<Player> players = new List<Player>(); static Saved load;
  static List<int>[] seats; static string[] carts, pos; static List<Obj> saves = new List<Obj>();

  static Conn StreamOf(string id) { return conns.Find(c => c.es != null && c.es == id && !c.close); }
  static Player Find(string id) { return players.Find(p => p.id == id); }
  // the host: whoever sits at the computer that runs this program, otherwise the first player
  static Player Host() { return players.Find(p => p.local) ?? players.FirstOrDefault(); }
  // who controls player number i: the player - or, while they are away, the host (or the first one who is there)
  static int ControlFor(int i) {
    if (i < 0 || i >= players.Count) return 0; Player p = players[i], h = Host();
    if (p.online) return p.pid; if (h != null && h.online) return h.pid;
    Player o = players.Find(q => q.online); return o != null ? o.pid : p.pid;
  }
  static void Event(Conn c, string type, string json) { if (c != null) c.Send("event: " + type + "\ndata: " + json + "\n\n"); }
  static void Others(Player p, string type, string json, long max) {
    foreach (Conn c in conns) if (c.es != null && !(p != null && c.es == p.id) && !(max > 0 && c.Waiting > max)) Event(c, type, json);
  }
  static void Others(Player p, string type, string json) { Others(p, type, json, 0); }
  static Obj PlayerInfo(Player q, bool all) {
    Obj o = new Obj(); if (all) o["pid"] = q.pid; o["name"] = q.name; o["color"] = q.color; o["sex"] = q.sex; o["tee"] = q.tee; o["cart"] = q.cart;
    if (q.clubRef != null) o["clubRef"] = q.clubRef; if (q.clubM.HasValue) o["clubM"] = q.clubM.Value; if (q.clubF.HasValue) o["clubF"] = q.clubF.Value;
    if (all) { o["online"] = q.online ? 1 : 0; o["ready"] = q.ready ? 1 : 0; if (q.seat.HasValue) o["seat"] = q.seat.Value; }
    return o;
  }
  static string RoomFor(string id) {
    Player p = Find(id), h = Host(); Obj o = new Obj();
    o["phase"] = play ? "play" : "lobby"; o["rid"] = rid; o["ctl"] = ctl; o["n"] = n; o["setup"] = setup; o["you"] = p != null ? p.pid : 0; o["host"] = h != null ? h.pid : 0;
    o["port"] = port; o["addr"] = addr; o["players"] = players.Select(q => PlayerInfo(q, true)).ToList();
    if (!play) {     // the saved rounds, for the host - or for the computer this program runs on before anybody has joined there
      Conn c = StreamOf(id); bool mine = p != null ? p == h : c != null && c.local && !(h != null && h.local);
      if (load != null) o["load"] = load.card; if (mine && saves.Count > 0) o["saves"] = saves;
    }
    return Json.Write(o);
  }
  static void Room() { foreach (Conn c in conns) if (c.es != null) Event(c, "room", RoomFor(c.es)); }
  static string SeatsJson() { Obj o = new Obj(); o["occ"] = seats; o["carts"] = carts.Select(x => new Raw(x)).ToList(); o["pos"] = pos.Select(x => new Raw(x)).ToList(); return Json.Write(o); }
  static void Seats() { Others(null, "g", SeatsJson()); }
  static bool GetOut(int i) { bool r = false; foreach (List<int> s in seats) if (s.Remove(i)) r = true; return r; }
  static void ClearSeats() { seats = new[] { new List<int>(), new List<int>(), new List<int>(), new List<int>() }; carts = new string[4]; pos = new string[4]; }
  static string StateJson(bool full) { return "{\"ctl\":" + ctl + ",\"n\":" + n + ",\"over\":" + (over ? 1 : 0) + (full ? ",\"st\":" + state + ",\"seats\":" + SeatsJson() : "") + "}"; }

  static void SetPlayer(Player p, Obj d) {
    string nm = Regex.Replace((d.Get("name") is string ? d.Str("name") : "").ToUpperInvariant(), @"[^\p{L}\p{N} .\-]", ""); if (nm.Length > 6) nm = nm.Substring(0, 6); nm = nm.Trim();
    p.name = nm.Length > 0 ? nm : "P" + p.pid;
    List<string> wish = new List<string> { d.Str("color"), p.color }; wish.AddRange(COLORS);
    p.color = wish.First(c => COLORS.Contains(c) && !players.Any(q => q != p && q.color == c));
    p.sex = d.Str("sex") == "f" ? "f" : "m";
    string[] tees = p.sex == "f" ? new[] { "red", "blue" } : new[] { "yellow", "white" }; p.tee = tees.Contains(d.Str("tee")) ? d.Str("tee") : tees[0];
    // golf cart 1-4, two players at most in each; without a wish (or if it is full) they keep theirs or get one of their own
    Func<int, int> inCart = c => players.Count(q => q != p && q.cart == c); double? w = Num(d.Get("cart"), 1, 4); int want = w.HasValue ? (int)w.Value : 0;
    p.cart = want > 0 && inCart(want) < 2 ? want : p.cart > 0 && inCart(p.cart) < 2 ? p.cart : Enumerable.Range(1, 4).First(c => inCart(c) == 0);
    p.clubRef = Regex.IsMatch(d.Str("clubRef"), @"^[A-Z0-9]{2}\z") ? d.Str("clubRef") : null; p.clubM = Num(d.Get("clubM"), 10, 400); p.clubF = Num(d.Get("clubF"), 0.5, 1.5);
  }
  static void HandOver() {     // the browser in control went away: the round goes on from the last finished turn
    int c = ControlFor(cur); if (c == ctl) return;
    ctl = c; Others(null, "c", StateJson(false)); Room();
  }
  static void ToLobby() {
    SaveRound(); ClearSeats(); load = null; file = ""; ListSaves(); play = over = false; state = null; n = ctl = cur = 0;
    players.RemoveAll(p => !p.online); foreach (Player p in players) { p.ready = false; p.seat = null; }
  }

  // ---------- saved rounds (see host.pl) ----------
  static void ListSaves() {
    saves = new List<Obj>(); if (!Directory.Exists(dir)) return;
    List<string> f = Directory.GetFiles(dir, "*.save").Where(x => Regex.IsMatch(Path.GetFileName(x), @"^[0-9-]+\.save\z")).ToList(); f.Sort(string.CompareOrdinal); f.Reverse();
    foreach (string path in f) {
      string id = Path.GetFileNameWithoutExtension(path); Saved s = ReadSave(id); Obj st = s == null ? null : Json.Read(s.raw) as Obj; if (st == null || st.List("players") == null) continue;
      if (saves.Count >= KEEP) { try { File.Delete(path); } catch (IOException) { } catch (UnauthorizedAccessException) { } continue; }
      Obj o = new Obj(); o["id"] = id; o["date"] = s.meta.Get("date"); o["course"] = s.meta.Sub("setup").Get("course"); o["hole"] = st.Get("hole"); o["over"] = st.True("over") ? 1 : 0;
      o["players"] = st.List("players").OfType<Obj>().Select(q => { Obj r = new Obj(); foreach (string k in new[] { "name", "color", "scores", "strokes" }) r[k] = q.Get(k); return r; }).ToList();
      saves.Add(o);
    }
  }
  static Saved ReadSave(string id) {
    try {
      string[] l = File.ReadAllText(Path.Combine(dir, id + ".save"), Utf8).Split('\n'); if (l.Length < 2) return null;
      Obj m = Json.Read(l[0]) as Obj; if (m == null || m.Sub("setup") == null || m.List("players") == null) return null;
      int k = m.List("players").Count; return k > 0 && k <= MAX_PLAYERS && m.List("players").All(q => q is Obj) ? new Saved { meta = m, raw = l[1].TrimEnd('\r') } : null;
    } catch (IOException) { return null; } catch (UnauthorizedAccessException) { return null; }
  }
  static bool SaveRound() {     // true if the round is on the disk
    if (!play || state == null || file == "") return false;
    Obj st = Json.Read(state) as Obj; if (st == null || st.List("players") == null) return false;
    string f = Path.Combine(dir, file + ".save");
    try {
      if (st.True("done")) { File.Delete(f); return true; }                                              // played to the end: nothing to continue
      if (!File.Exists(f) && !st.List("players").OfType<Obj>().Any(q => q.True("strokes") || (q.Sub("scores") != null && q.Sub("scores").Count > 0))) return true;     // nobody has hit a ball yet
      Obj m = new Obj(); m["v"] = 1; m["date"] = (long)(DateTime.UtcNow - new DateTime(1970, 1, 1)).TotalSeconds; m["setup"] = setup; m["cur"] = cur; m["over"] = over ? 1 : 0;
      m["seats"] = new Raw(SeatsJson()); m["players"] = players.Select(q => PlayerInfo(q, false)).ToList();
      Directory.CreateDirectory(dir); File.WriteAllText(f + ".new", Json.Write(m) + "\n" + state + "\n", Utf8);
      if (File.Exists(f)) File.Replace(f + ".new", f, null); else File.Move(f + ".new", f);
      return true;
    } catch (Exception e) {
      if (!(e is IOException || e is UnauthorizedAccessException)) throw;
      if (!warned) { warned = true; Console.WriteLine("  The round could not be saved in " + dir + ": " + e.Message); }
      return false;
    }
  }
  static void FindSeats() {     // whoever has the name of somebody in the saved round is that player
    if (load == null) return; List<Obj> l = load.meta.List("players").Cast<Obj>().ToList();
    foreach (Player p in players) {
      if (p.seat.HasValue) continue;
      for (int i = 0; i < l.Count; i++) if (l[i].Str("name") == p.name && !players.Any(q => q.seat == i)) { p.seat = i; break; }
    }
  }
  static List<double> Pose(object v) { List<object> l = v as List<object>; return l != null && l.Count == 3 && l.All(x => x is double) ? l.Cast<double>().ToList() : null; }
  static void ContinueRound() {
    Obj m = load.meta, s = m.Sub("seats") ?? new Obj(), st = Json.Read(load.raw) as Obj ?? new Obj(); List<Player> seated = new List<Player>(); int i = 0;
    foreach (Obj d in m.List("players").Cast<Obj>()) {      // everybody gets their old player back; who is not here counts as away
      Player p = players.Find(q => q.seat == i) ?? new Player { id = "-", pid = ++lastPid, left = true };
      p.name = d.Str("name"); p.color = d.Str("color"); p.sex = d.Str("sex"); p.tee = d.Str("tee"); p.cart = d.Int("cart");
      p.clubRef = d.Get("clubRef") as string; p.clubM = Num(d.Get("clubM"), 10, 400); p.clubF = Num(d.Get("clubF"), 0.5, 1.5); p.ready = false;
      seated.Add(p); i++;
    }
    foreach (Player p in players) p.seat = null;
    ClearSeats(); List<object> none = new List<object>(), sc = s.List("carts") ?? none, sp = s.List("pos") ?? none, so = s.List("occ") ?? none, kc = st.List("carts") ?? none;
    List<double>[] at = new List<double>[4];
    for (int k = 0; k < 4; k++) { at[k] = k < sp.Count ? Pose(sp[k]) : null; List<double> c = k < sc.Count ? Pose(sc[k]) : null; carts[k] = c != null ? Json.Write(c) : null; }
    for (int k = 0; k < 4; k++) {                           // nobody sits in a cart at first: they stand next to it
      List<double> c = k < sc.Count ? Pose(sc[k]) : null; Obj q = k < kc.Count ? kc[k] as Obj : null;
      if (c == null && q != null) c = Pose(new List<object> { q.Get("x"), q.Get("z"), q.Get("yaw") });
      List<object> occ = k < so.Count ? so[k] as List<object> : null; if (c == null || occ == null) continue; int side = 1;
      foreach (double w in occ.OfType<double>()) if (w >= 0 && w < 4) { at[(int)w] = new List<double> { c[0] - side * 1.3 * Math.Cos(c[2]), c[1] + side * 1.3 * Math.Sin(c[2]), c[2] }; side = -1; }
    }
    for (int k = 0; k < 4; k++) pos[k] = at[k] != null ? Json.Write(at[k]) : null;
    play = true; n = 1; cur = Math.Max(0, Math.Min(seated.Count - 1, m.Int("cur"))); over = m.True("over"); state = load.raw; setup = m.Sub("setup"); file = load.card.Str("id"); load = null; players = seated;
    rid++; ctl = ControlFor(cur);
    Others(null, "s", StateJson(true)); Room();             // (first the state: with the room message the browsers start)
  }

  // ---------- messages ----------
  static void Message(string id, bool local, string line) {
    int tab = line.IndexOf('\t'); string t = tab < 0 ? line : line.Substring(0, tab), arg = tab < 0 ? "" : line.Substring(tab + 1);
    Player p = Find(id), h = Host(); if (p != null) p.seen = Now;
    bool isHost = p != null && p == h;
    if (t == "p") return;
    if (t == "j") {
      Obj d = Json.Read(arg) as Obj; if (d == null) return;
      if (p == null && play) {                              // a round is on: only somebody who was away can take their seat again
        string nm = d.Str("name").ToUpperInvariant(); p = players.Find(q => !q.online && q.name == nm);
        if (p == null) { Event(StreamOf(id), "no", "\"playing\""); return; }
        p.id = id; p.local = local;
      } else if (p == null) {
        if (players.Count >= MAX_PLAYERS) { Event(StreamOf(id), "no", "\"full\""); return; }
        p = new Player { id = id, pid = ++lastPid, local = local }; players.Add(p);
      }
      if (!play) {
        SetPlayer(p, d);
        if (load != null && p.seat.HasValue && ((Obj)load.meta.List("players")[p.seat.Value]).Str("name") != p.name) p.seat = null;
        FindSeats();
      }
      p.online = true; p.left = false; p.seen = Now; Room(); return;
    }
    if (p == null) return;
    if (t == "l") {
      if (!play) players.Remove(p); else { p.online = p.ready = false; p.left = true; if (GetOut(players.IndexOf(p))) Seats(); }
      Room(); return;
    }
    if (!play) {
      if (t == "a") {                                       // "that's me": take a place in the saved round
        if (load == null || !Regex.IsMatch(arg, @"^[0-3]\z")) return; int i = arg[0] - '0'; List<object> l = load.meta.List("players");
        if (i >= l.Count || players.Any(q => q != p && q.seat == i)) return;
        p.seat = i; p.name = ((Obj)l[i]).Str("name"); Room(); return;
      }
      if (!isHost) return;
      if (t == "load") {
        load = null; foreach (Player q in players) q.seat = null;
        Obj card = saves.Find(v => v.Str("id") == arg); Saved s = card != null ? ReadSave(arg) : null;
        if (s != null) { s.card = card; load = s; FindSeats(); }
        Room();
      } else if (t == "x") {
        if (!saves.Any(v => v.Str("id") == arg)) return;
        try { File.Delete(Path.Combine(dir, arg + ".save")); } catch (IOException) { } catch (UnauthorizedAccessException) { }
        if (load != null && load.card.Str("id") == arg) load = null; ListSaves(); Room();
      } else if (t == "u") { Obj d = Json.Read(arg) as Obj; if (d != null && arg.Length < 2000) { setup = d; Room(); } }
      else if (t == "k") { players.RemoveAll(q => q != p && q.pid.ToString() == arg); Room(); }
      else if (t == "go" && load != null) { if (p.seat.HasValue) ContinueRound(); }
      else if (t == "go") {
        players.RemoveAll(q => !q.online); if (players.Count < 2) { Room(); return; }
        ClearSeats(); play = true; n = cur = 0; over = false; state = null; rid++; foreach (Player q in players) q.ready = false;
        file = DateTime.Now.ToString("yyyyMMdd-HHmmss", CultureInfo.InvariantCulture); ctl = ControlFor(0); Room();
      }
      return;
    }
    // ---- during a round ----
    if (t == "r") { p.ready = true; Room(); }
    else if (t == "w") Event(StreamOf(id), "saved", SaveRound() ? "1" : "0");
    else if (t == "end") { if (isHost) { p.online = true; p.left = false; ToLobby(); Room(); } }
    else if (t == "v") { if (isHost) Others(p, "v", arg); }
    else if (t == "q") { Player c = players.Find(q => q.pid == ctl); if (c != null) Event(StreamOf(c.id), "q", "{\"from\":" + p.pid + ",\"host\":" + (isHost ? 1 : 0) + ",\"q\":" + arg + "}"); }
    else if (t == "f" || t == "g" || t == "o") {            // everybody moves themselves (and whoever is in control the current player)
      string[] a = arg.Split(new[] { '\t' }, 5); int i = a[0].Length == 1 ? a[0][0] - '0' : -1, c = a.Length > 1 && a[1].Length == 1 ? a[1][0] - '0' : -1;
      if (i < 0 || i >= players.Count || !(players[i] == p || (p.pid == ctl && i == cur))) return; if (c < 0 || c > 3) c = -1;
      if (t == "o") { if (GetOut(i)) Seats(); return; }
      if (t == "g") { if (c < 0) return; if (seats[c].Count < 2 && !seats[c].Contains(i)) { GetOut(i); seats[c].Add(i); } Seats(); return; }
      if (a.Length < 5) return;
      if (IsPose(a[3])) pos[i] = a[3];                      // where everything is, for somebody who comes back
      if (c >= 0 && IsPose(a[2]) && seats[c].Count > 0 && seats[c][0] == i) carts[c] = a[2];
      Others(p, "f", a[4], 262144);                         // a slow receiver skips pictures, never turns
    } else if (p.pid == ctl) {
      if (t == "e") Others(p, "e", arg);
      else if (t == "s") {
        string[] a = arg.Split(new[] { '\t' }, 4); int c = a[0].Length == 1 ? a[0][0] - '0' : -1; if (a.Length < 4 || c < 0 || c >= players.Count) return;
        if (Truthy(a[2])) { ClearSeats(); Seats(); }        // everybody stands at the next tee
        cur = c; over = Truthy(a[1]); state = a[3]; n++;
        if (!over) ctl = ControlFor(cur);                   // hole finished: whoever holed out last leads on to the next one
        Others(p, "s", StateJson(true)); Event(StreamOf(id), "s", StateJson(false));
        SaveRound();
      }
    }
  }
  static bool IsPose(string s) { return Regex.IsMatch(s, @"^\[-?[0-9.]+,-?[0-9.]+,-?[0-9.]+\]\z"); }

  // players come and go
  static double alive;
  static void Tick() {
    double now = Now; bool changed = false;
    foreach (Player p in players) {
      if (!p.left && StreamOf(p.id) != null && now - p.seen < SILENT) { p.gone = null; if (!p.online) { p.online = true; changed = true; } }
      else { if (!p.gone.HasValue) p.gone = now; if (p.online && now - p.gone.Value > GRACE) { p.online = p.ready = false; changed = true; if (GetOut(players.IndexOf(p))) Seats(); } }
    }
    if (!play && players.RemoveAll(p => p.gone.HasValue && now - p.gone.Value >= LOBBY_GRACE) > 0) changed = true;
    if (changed) Room();
    if (play) { Player c = players.Find(p => p.pid == ctl); if ((c == null || !c.online) && players.Any(p => p.online)) HandOver(); }
    if (now - alive > 10) { alive = now; foreach (Conn c in conns) if (c.es != null) c.Send(": still here\n\n"); }
  }

  // ---------- http ----------
  static void Reply(Conn c, string code, string type, byte[] body, string extra) {
    c.Send("HTTP/1.1 " + code + "\r\nContent-Type: " + type + "\r\nContent-Length: " + body.Length + "\r\nCache-Control: no-cache\r\nX-Content-Type-Options: nosniff\r\n" + extra + "\r\n"); if (body.Length > 0) c.Send(body);
  }
  static void Reply(Conn c, string code, string type, string body) { Reply(c, code, type, Utf8.GetBytes(body), ""); }
  static int HeadEnd(Conn c) { for (int i = 3; i < c.len; i++) if (c.inb[i] == 10 && c.inb[i - 1] == 13 && c.inb[i - 2] == 10 && c.inb[i - 3] == 13) return i + 1; return -1; }
  static void Parse(Conn c) {
    int end;
    while (c.es == null && (end = HeadEnd(c)) > 0) {
      string head = Encoding.ASCII.GetString(c.inb, 0, end); Match l = Regex.Match(head, @"^Content-Length:\s*([0-9]{1,9})\s*$", RegexOptions.Multiline | RegexOptions.IgnoreCase);
      int size = l.Success ? int.Parse(l.Groups[1].Value) : 0; if (size > 2000000) { c.End(false); return; }
      if (c.len < end + size) return;
      string body = Utf8.GetString(c.inb, end, size); c.len -= end + size; Buffer.BlockCopy(c.inb, end + size, c.inb, 0, c.len);
      Match m = Regex.Match(head, @"^([A-Z]+) (\S+) HTTP"); if (!m.Success) { c.End(false); return; }
      Request(c, m.Groups[1].Value, m.Groups[2].Value, head, body);
    }
    if (c.es == null && (c.len > 2100000 || (c.len > 65536 && HeadEnd(c) < 0))) c.End(false);
  }
  static void Request(Conn c, string method, string url, string head, string body) {
    int k = url.IndexOf('?'); string path = Regex.Replace(k < 0 ? url : url.Substring(0, k), "%([0-9a-fA-F]{2})", x => ((char)Convert.ToInt32(x.Groups[1].Value, 16)).ToString()), query = k < 0 ? "" : url.Substring(k + 1);
    Match q = Regex.Match(query, @"(?:^|&)id=([A-Za-z0-9]{12,40})(?:&|\z)"); string id = q.Success ? q.Groups[1].Value : null;
    if (path == "/mp/info") { Obj o = new Obj(); o["swissgolf"] = 1; o["port"] = port; o["addr"] = addr; Reply(c, "200 OK", TYPE["json"], Json.Write(o)); return; }
    if (path == "/mp/events" && method == "GET" && id != null) {
      lock (room) {
        Conn old = StreamOf(id); if (old != null) { Event(old, "dup", "1"); old.End(false); }
        c.es = id; Player p = Find(id); if (p != null) p.seen = Now;
        c.Send("HTTP/1.1 200 OK\r\nContent-Type: text/event-stream\r\nCache-Control: no-cache\r\nConnection: keep-alive\r\n\r\nretry: 1000\n\n");
        Event(c, "room", RoomFor(id)); if (state != null) Event(c, "s", StateJson(true));
      }
      return;
    }
    if (path == "/mp/send" && method == "POST" && id != null && Regex.IsMatch(head, "^X-SwissGolf:", RegexOptions.Multiline | RegexOptions.IgnoreCase)) {      // (the header keeps other web sites out)
      lock (room) foreach (string l in body.Replace("\r", "").Split('\n')) if (l != "") Message(id, c.local, l);
      Reply(c, "200 OK", "text/plain", ""); return;
    }
    if (method != "GET" && method != "HEAD") { Reply(c, "405 Method Not Allowed", "text/plain", ""); return; }
    if (path == "/") path = "/index.html";
    Match e = Regex.Match(path, @"^/(?:index\.html|(?:css|js|lib|maps|models|textures|docs)/[A-Za-z0-9_./ -]+\.([A-Za-z0-9_]+))\z");
    FileInfo f = e.Success && !Regex.IsMatch(path, @"/\.|//|/topo/") ? new FileInfo(Path.Combine(root, path.Substring(1).Replace('/', Path.DirectorySeparatorChar))) : null;
    byte[] data = null; string tag = null;
    try {
      if (f != null && f.Exists) {
        tag = "\"" + f.LastWriteTimeUtc.Ticks + "-" + f.Length + "\"";
        if (Regex.IsMatch(head, @"^If-None-Match:\s*" + Regex.Escape(tag), RegexOptions.Multiline | RegexOptions.IgnoreCase)) { c.Send("HTTP/1.1 304 Not Modified\r\nETag: " + tag + "\r\nCache-Control: no-cache\r\n\r\n"); return; }
        using (FileStream s = new FileStream(f.FullName, FileMode.Open, FileAccess.Read, FileShare.ReadWrite)) { data = new byte[s.Length]; for (int a = 0, r; a < data.Length && (r = s.Read(data, a, data.Length - a)) > 0; ) a += r; }
      }
    } catch (IOException) { data = null; } catch (UnauthorizedAccessException) { data = null; }
    if (data == null) { Reply(c, "404 Not Found", "text/plain", "Not found\n"); return; }
    string type; if (!TYPE.TryGetValue(path.Substring(path.LastIndexOf('.') + 1).ToLowerInvariant(), out type)) type = "application/octet-stream";
    Reply(c, "200 OK", type, data, "ETag: " + tag + "\r\n");
  }

  // ---------- start ----------
  // this computer's addresses, the one with a way out (Wi-Fi / Ethernet) first: those of a VPN or a virtual machine are no use to the others
  static List<string> Addresses() {
    List<KeyValuePair<int, string>> l = new List<KeyValuePair<int, string>>();
    try {
      foreach (NetworkInterface i in NetworkInterface.GetAllNetworkInterfaces()) {
        if (i.OperationalStatus == OperationalStatus.Down || i.NetworkInterfaceType == NetworkInterfaceType.Loopback) continue;
        IPInterfaceProperties p = i.GetIPProperties(); int rank = 0;
        if (!p.GatewayAddresses.Any(g => g.Address.AddressFamily == AddressFamily.InterNetwork && !g.Address.Equals(IPAddress.Any))) rank += 2;
        if (i.NetworkInterfaceType != NetworkInterfaceType.Wireless80211 && i.NetworkInterfaceType != NetworkInterfaceType.Ethernet && i.NetworkInterfaceType != NetworkInterfaceType.GigabitEthernet) rank += 1;
        foreach (UnicastIPAddressInformation u in p.UnicastAddresses) {
          string a = u.Address.ToString(); if (u.Address.AddressFamily == AddressFamily.InterNetwork && !a.StartsWith("127.") && !a.StartsWith("169.254.")) l.Add(new KeyValuePair<int, string>(rank, a));
        }
      }
    } catch (NetworkInformationException) { }
    return l.OrderBy(x => x.Key).Select(x => x.Value).ToList();
  }
  static TcpListener Listen(int p) {
    // (Windows would let us listen beside a program that uses only 127.0.0.1. ExclusiveAddressUse would prevent that, but it also
    // keeps the port blocked for a while after this program was closed, and the others would find a new address.)
    try { if (IPGlobalProperties.GetIPGlobalProperties().GetActiveTcpListeners().Any(e => e.Port == p)) return null; } catch (NetworkInformationException) { }
    try { TcpListener l = new TcpListener(IPAddress.Any, p); l.Start(64); return l; } catch (SocketException) { return null; }
  }
  static void Accept(object o) {
    TcpListener l = (TcpListener)o;
    for (; ; ) {
      Socket s; try { s = l.AcceptSocket(); } catch (SocketException) { if (stop) return; Thread.Sleep(50); continue; } catch (ObjectDisposedException) { return; }
      try {
        s.NoDelay = true; IPAddress a = ((IPEndPoint)s.RemoteEndPoint).Address; Conn c = new Conn { s = s, local = IPAddress.IsLoopback(a) || a.Equals(((IPEndPoint)s.LocalEndPoint).Address) };
        lock (room) { if (conns.Count >= 200) { s.Close(); continue; } conns.Add(c); }
        new Thread(c.Writer) { IsBackground = true }.Start(); new Thread(c.Reader) { IsBackground = true }.Start();
      } catch (SocketException) { s.Close(); } catch (ObjectDisposedException) { }
    }
  }
  delegate bool CtrlHandler(int sig);
  static CtrlHandler closing;
  [DllImport("kernel32.dll")] static extern bool SetConsoleCtrlHandler(CtrlHandler h, bool add);
  [DllImport("kernel32.dll")] static extern uint SetThreadExecutionState(uint flags);

  // args: [port] [--no-browser]
  public static int Run(string args) {
    root = Directory.GetCurrentDirectory(); dir = Path.Combine(Path.Combine(root, "multiplayer"), "saved");
    string[] a = (args ?? "").Split(new[] { ' ' }, StringSplitOptions.RemoveEmptyEntries); int want = 0; foreach (string x in a) { int v; if (int.TryParse(x, out v)) want = v; }
    if (!File.Exists(Path.Combine(root, "index.html"))) { Console.WriteLine("\n  The game files are missing. Unpack the whole ZIP file first."); return 1; }
    TcpListener l = null; for (port = want > 0 ? want : 8000; port <= (want > 0 ? want : 8010); port++) if ((l = Listen(port)) != null) break;
    if (l == null) { Console.WriteLine("\n  Could not open a network port (" + (want > 0 ? want.ToString() : "8000-8010") + "). Is another copy of this program running?"); return 1; }
    addr = Addresses(); ClearSeats(); ListSaves();
    Console.CancelKeyPress += (o, e) => { e.Cancel = true; stop = true; };
    if (Path.DirectorySeparatorChar == '\\') {
      closing = sig => { if (sig >= 2) lock (room) SaveRound(); return false; }; SetConsoleCtrlHandler(closing, true);     // the window is closed, or Windows shuts down
      SetThreadExecutionState(0x80000001);                                                                                // keeps the computer awake meanwhile
    }
    new Thread(Accept) { IsBackground = true }.Start(l);
    Console.WriteLine("\n  SwissGolf - play together on the same Wi-Fi\n  -------------------------------------------");
    if (addr.Count > 0) Console.WriteLine("  The others open this address in their browser:\n\n      http://" + addr[0] + ":" + port + "\n");
    else Console.WriteLine("  No network found - connect this computer to the Wi-Fi first.\n");
    if (addr.Count > 1) Console.WriteLine("      (if that does not work: " + string.Join(", ", addr.Skip(1).Select(x => "http://" + x + ":" + port).ToArray()) + ")\n");
    if (Path.DirectorySeparatorChar == '\\') Console.WriteLine("  If Windows asks about the firewall, click \"Allow access\" - otherwise the others cannot connect.\n");
    Console.WriteLine("  On this computer the game opens by itself (http://127.0.0.1:" + port + ").\n  Keep this window open while you play. Ctrl-C or closing it ends the game for everybody.\n  The round is saved after every turn, so you can continue it another time.\n");
    if (!a.Contains("--no-browser")) try { Process.Start(new ProcessStartInfo("http://127.0.0.1:" + port + "/") { UseShellExecute = true }); } catch (Exception) { }
    while (!stop) { Thread.Sleep(500); lock (room) Tick(); }
    lock (room) SaveRound(); l.Stop();
    return 0;
  }
}
