import { useState } from "react";
import { useNavigate, Navigate } from "react-router-dom";
import { useApp } from "@/contexts/AppContext";
import { authApi } from "@/lib/api";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { ArrowRight, Globe2, Cpu, BarChart3, Users, AlertCircle, Loader2, Eye, EyeOff } from "lucide-react";

const SIDEBAR_BG   = "hsl(222, 60%, 12%)";
const NAV_MID      = "hsl(215, 50%, 25%)";
const NAV_END      = "hsl(211, 70%, 35%)";
const PRIMARY_DEEP = "hsl(222, 60%, 16%)";
const PRIMARY_GLOW = "hsl(215, 50%, 35%)";
const ACCENT_BLUE  = "hsl(215, 80%, 60%)";

const stats = [
  { label: "Years", value: "20+" },
  { label: "Countries", value: "25+" },
  { label: "Clients", value: "500+" },
];

const Login = () => {
  const { setIsLoggedIn, setCurrentUser, isLoggedIn, activeRegionId, activeCompanyId, role, activeDesignation } = useApp();
  const navigate = useNavigate();

  const [username, setUsername] = useState("");
  const [password, setPassword] = useState("");
  const [error, setError] = useState("");
  const [loading, setLoading] = useState(false);
  const [showPassword, setShowPassword] = useState(false);

  // Already authenticated — skip the login form entirely
  // Management and Finance Manager go straight to dashboard (no region lock)
  if (isLoggedIn) {
    const isFinanceExecutive = role === 'finance' && activeDesignation === 'Finance Executive';
    const hasFullContext = isFinanceExecutive
      ? activeRegionId !== null && activeCompanyId !== null
      : activeRegionId !== null;
    if (role === 'management' || hasFullContext) {
      return <Navigate to="/dashboard" replace />;
    }
    return <Navigate to="/select-context" replace />;
  }

  const handleLogin = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!username.trim() || !password.trim()) {
      setError("Please enter your Employee ID / Email and password.");
      return;
    }
    setError("");
    setLoading(true);
    try {
      const user = await authApi.login(username.trim(), password);
      setCurrentUser(user);
      setIsLoggedIn(true);
      const r = (user.activeRole ?? user.role ?? '').toLowerCase();
      const d = (user.activeDesignation ?? user.designation ?? '');
      const isFinanceManager   = r === 'finance' && d === 'Finance Manager';
      const isFinanceExecutive  = r === 'finance' && d === 'Finance Executive';
      if ((user.requiresContextSelection || isFinanceExecutive) && !isFinanceManager) {
        navigate("/select-context");
      } else {
        navigate(user.defaultRoute ?? "/dashboard");
      }
    } catch (err) {
      const msg = err instanceof Error ? err.message : String(err);
      if (msg.toLowerCase().includes('fetch') || msg.toLowerCase().includes('network') || msg.toLowerCase().includes('failed to fetch')) {
        setError("Cannot reach server. Make sure XAMPP/Apache is running.");
      } else {
        setError("Invalid credentials. Please try again.");
      }
    } finally {
      setLoading(false);
    }
  };

  return (
    <div className="min-h-screen flex bg-white font-sans">

      {/* ── Left — Ducont Brand Panel ── */}
      <div
        className="hidden lg:flex lg:w-[52%] relative overflow-hidden flex-col justify-between p-12"
        style={{ background: `linear-gradient(135deg, ${SIDEBAR_BG} 0%, ${NAV_MID} 55%, ${NAV_END} 100%)` }}
      >
        {/* Grid dot pattern */}
        <div className="absolute inset-0 opacity-[0.05]"
          style={{
            backgroundImage: "radial-gradient(circle at 1px 1px, white 1px, transparent 0)",
            backgroundSize: "28px 28px",
          }}
        />
        {/* Glow orbs */}
        <div className="absolute -top-40 -right-40 w-[500px] h-[500px] rounded-full blur-3xl opacity-20"
          style={{ background: ACCENT_BLUE }} />
        <div className="absolute -bottom-40 -left-20 w-[400px] h-[400px] rounded-full blur-3xl opacity-10"
          style={{ background: PRIMARY_GLOW }} />

        {/* Top — Logo */}
        <div className="relative z-10">
          <div className="flex items-center gap-4 mb-2">
            <img
              src="https://www.ducont.com/wp-content/uploads/2020/09/new-ducont-logo-01.png"
              alt="Ducont"
              className="h-10 w-auto object-contain brightness-0 invert"
              onError={(e) => { (e.target as HTMLImageElement).style.display = "none"; }}
            />
          </div>
          <p className="text-white/40 text-xs uppercase tracking-[0.2em] mt-1 ml-0.5">
            Digital Platform
          </p>
        </div>

        {/* Middle — Headline + Stats */}
        <div className="relative z-10 space-y-10">
          <h1 className="text-4xl xl:text-5xl font-bold text-white leading-[1.15] tracking-tight font-display">
            Shaping the Future<br />
            <span style={{ color: ACCENT_BLUE }}>with 20+ Years</span><br />
            of Innovation.
          </h1>

          {/* Stats */}
          <div className="flex gap-10">
            {stats.map(({ label, value }) => (
              <div key={label}>
                <p className="text-3xl font-bold text-white font-display">{value}</p>
                <p className="text-white/45 text-xs uppercase tracking-wider mt-0.5">{label}</p>
              </div>
            ))}
          </div>
        </div>

        {/* Bottom — Service tags */}
        <div className="relative z-10">
          <div className="h-px w-full bg-white/10 mb-5" />
          <div className="flex flex-wrap gap-2">
            {["FSM", "IT Consulting", "Enterprise Mobility", "RPA", "Analytics", "Staffing"].map((s) => (
              <span key={s} className="px-3 py-1 rounded-full text-[11px] font-medium text-white/55 border border-white/15 bg-white/5">
                {s}
              </span>
            ))}
          </div>
        </div>
      </div>

      {/* ── Right — Login Form ── */}
      <div className="flex-1 flex items-center justify-center p-6 sm:p-10 relative" style={{ background: "hsl(220, 33%, 98%)" }}>
        {/* Subtle grid background matching app bg */}
        <div className="absolute inset-0 grid-bg opacity-60" />

        <div className="w-full max-w-[420px] relative">

          {/* Mobile logo */}
          <div className="lg:hidden flex items-center gap-3 mb-8">
            <div className="w-10 h-10 rounded-xl flex items-center justify-center text-white"
              style={{ background: `linear-gradient(135deg, ${SIDEBAR_BG}, ${NAV_END})` }}>
              <BarChart3 className="w-5 h-5" />
            </div>
            <div>
              <span className="font-bold text-lg text-gray-900 font-display">Ducont</span>
              <p className="text-[10px] text-gray-400 uppercase tracking-widest">Digital Platform</p>
            </div>
          </div>

          {/* Card */}
          <div className="bg-white rounded-2xl shadow-xl shadow-gray-200/80 border border-gray-100 p-8 space-y-7">

            {/* Header */}
            <div className="space-y-1.5">
              <div className="flex items-center gap-2 mb-3">
                <div className="w-6 h-6 rounded-full" style={{ background: `linear-gradient(135deg, ${SIDEBAR_BG}, ${NAV_END})` }} />
                <span className="text-xs font-semibold uppercase tracking-[0.15em]"
                  style={{ color: PRIMARY_DEEP }}>
                  Ducont Digital Platform
                </span>
              </div>
              <h2 className="text-2xl font-bold text-gray-900 font-display">
                Welcome back
              </h2>
              <p className="text-gray-500 text-sm">Sign in with your Employee ID / Email and password</p>
            </div>

            <form onSubmit={handleLogin} className="space-y-5">

              {/* Employee ID / Email */}
              <div className="space-y-1.5">
                <Label htmlFor="username" className="text-xs font-semibold uppercase tracking-wider text-gray-500">
                  Employee ID / Email
                </Label>
                <Input
                  id="username"
                  type="text"
                  placeholder="Enter your Employee ID or Email"
                  value={username}
                  onChange={(e) => { setUsername(e.target.value); setError(""); }}
                  className="h-11 border-gray-200 bg-gray-50 focus:bg-white text-sm"
                  autoComplete="username"
                  autoFocus
                />
              </div>

              {/* Password */}
              <div className="space-y-1.5">
                <Label htmlFor="password" className="text-xs font-semibold uppercase tracking-wider text-gray-500">
                  Password
                </Label>
                <div className="relative">
                  <Input
                    id="password"
                    type={showPassword ? "text" : "password"}
                    placeholder="••••••••"
                    value={password}
                    onChange={(e) => { setPassword(e.target.value); setError(""); }}
                    className="h-11 border-gray-200 bg-gray-50 focus:bg-white text-sm pr-11 [&::-ms-reveal]:hidden [&::-ms-clear]:hidden [&::-webkit-credentials-auto-fill-button]:hidden"
                    autoComplete="current-password"
                  />
                  <button
                    type="button"
                    onClick={() => setShowPassword((v) => !v)}
                    className="absolute right-3 top-1/2 -translate-y-1/2 text-gray-400 hover:text-gray-600 transition-colors"
                    tabIndex={-1}
                    aria-label={showPassword ? "Hide password" : "Show password"}
                  >
                    {showPassword ? <EyeOff className="w-4 h-4" /> : <Eye className="w-4 h-4" />}
                  </button>
                </div>
              </div>

              {/* Error */}
              {error && (
                <div className="flex items-center gap-2 text-sm text-red-600 bg-red-50 border border-red-100 rounded-lg px-3 py-2.5">
                  <AlertCircle className="w-4 h-4 shrink-0" />
                  {error}
                </div>
              )}

              {/* Submit */}
              <button
                type="submit"
                disabled={loading}
                className="w-full h-11 rounded-lg text-white text-sm font-semibold flex items-center justify-center gap-2 transition-all hover:opacity-90 active:scale-[0.99] group mt-1 disabled:opacity-60 disabled:cursor-not-allowed"
                style={{ background: `linear-gradient(90deg, ${SIDEBAR_BG} 0%, ${NAV_END} 100%)` }}
              >
                {loading ? (
                  <><Loader2 className="w-4 h-4 animate-spin" /> Signing in…</>
                ) : (
                  <>Sign In to Dashboard <ArrowRight className="w-4 h-4 transition-transform group-hover:translate-x-0.5" /></>
                )}
              </button>
            </form>

            {/* Footer note */}
            <div className="pt-1 border-t border-gray-100 text-center">
              <p className="text-xs text-gray-400">Use your Ducont Digital Platform credentials</p>
            </div>
          </div>

          {/* Bottom links */}
          <div className="flex items-center justify-center gap-5 mt-6 text-xs text-gray-400">
            <a href="https://www.ducont.com" target="_blank" rel="noreferrer" className="flex items-center gap-1 hover:text-gray-600 transition-colors">
              <Globe2 className="w-3 h-3" /> ducont.com
            </a>
            <span>·</span>
            <span className="flex items-center gap-1"><Cpu className="w-3 h-3" /> FSM Global</span>
            <span>·</span>
            <span className="flex items-center gap-1"><Users className="w-3 h-3" /> 25+ Countries</span>
          </div>
        </div>
      </div>
    </div>
  );
};

export default Login;
