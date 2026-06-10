import { useState, useEffect } from "react";
import { useNavigate, Navigate } from "react-router-dom";
import { useApp } from "@/contexts/AppContext";
import { CompanyOption, RegionOption } from "@/lib/api";
import { BarChart3, Globe2, ArrowRight, Loader2, MapPin, Building2 } from "lucide-react";

const SIDEBAR_BG   = "hsl(222, 60%, 12%)";
const NAV_END      = "hsl(211, 70%, 35%)";

interface Props {
  /** When true, user opened this via "Switch Context" and can cancel */
  allowCancel?: boolean;
}

export default function ContextSelection({ allowCancel = false }: Props) {
  const {
    role, activeDesignation,
    currentUser, availableRegions, availableCompanies,
    activeRegionId,
    switchContext,
  } = useApp();
  const navigate = useNavigate();

  const isFinanceExecutive = role === 'finance' && activeDesignation === 'Finance Executive';
  const shouldBypass = role === 'management' || (role === 'finance' && activeDesignation === 'Finance Manager');

  // All hooks must be called before any conditional return (Rules of Hooks)
  const [selectedRegion,  setSelectedRegion]  = useState<string | null>(activeRegionId);
  const [selectedCompany, setSelectedCompanyState] = useState<CompanyOption | null>(null);
  const [loading, setLoading] = useState(false);
  const [error,   setError]   = useState("");

  // Management and Finance Manager never need context selection — bypass immediately
  if (shouldBypass) {
    return <Navigate to="/dashboard" replace />;
  }

  const showRegionPicker = availableRegions.length > 1;

  // Companies in the selected region (Finance Executive only)
  const companiesForRegion: CompanyOption[] = isFinanceExecutive && selectedRegion
    ? availableCompanies.filter(c => c.region === selectedRegion)
    : [];

  // Auto-select when only one region
  useEffect(() => {
    if (!showRegionPicker && availableRegions.length === 1) {
      setSelectedRegion(availableRegions[0].id);
    }
  }, [availableRegions, showRegionPicker]);

  // Reset company when region changes
  useEffect(() => {
    setSelectedCompanyState(null);
  }, [selectedRegion]);

  // Auto-select company when only one available in the selected region
  useEffect(() => {
    if (isFinanceExecutive && companiesForRegion.length === 1) {
      setSelectedCompanyState(companiesForRegion[0]);
    }
  }, [companiesForRegion.length, isFinanceExecutive]); // eslint-disable-line react-hooks/exhaustive-deps

  const canContinue = isFinanceExecutive
    ? selectedRegion !== null && selectedCompany !== null
    : selectedRegion !== null;

  const handleContinue = async () => {
    if (!canContinue || !currentUser) return;
    setLoading(true);
    setError("");
    try {
      // Pass company atomically with the region for Finance Executive so both are
      // saved to the session in a single call — avoids the race condition where
      // switchContext saves region+no-company and setActiveCompany saves no-region+company.
      await switchContext(selectedRegion!, isFinanceExecutive ? selectedCompany : undefined);
      navigate("/dashboard");
    } catch {
      setError("Failed to set context. Please try again.");
    } finally {
      setLoading(false);
    }
  };

  return (
    <div className="min-h-screen flex items-center justify-center bg-slate-50 p-4">
      {/* Background grid */}
      <div className="absolute inset-0 opacity-[0.03]"
        style={{
          backgroundImage: "radial-gradient(circle at 1px 1px, #1e3a5f 1px, transparent 0)",
          backgroundSize: "28px 28px",
        }}
      />

      <div className="w-full max-w-md relative">
        {/* Card */}
        <div className="bg-white rounded-2xl shadow-xl shadow-gray-200/80 border border-gray-100 overflow-hidden">

          {/* Header strip */}
          <div
            className="px-8 py-6 flex items-center justify-between"
            style={{ background: `linear-gradient(135deg, ${SIDEBAR_BG} 0%, ${NAV_END} 100%)` }}
          >
            <div className="flex items-center gap-3">
              <div className="w-9 h-9 rounded-xl bg-white/10 flex items-center justify-center">
                <BarChart3 className="w-5 h-5 text-white" />
              </div>
              <div>
                <p className="text-white font-bold text-lg leading-tight">Ducont Digital Platform</p>
                <p className="text-white/50 text-xs uppercase tracking-widest">Select Work Context</p>
              </div>
            </div>
            <div className="text-right">
              <p className="text-white/70 text-xs">Welcome,</p>
              <p className="text-white font-semibold text-sm">{currentUser?.full_name ?? "User"}</p>
            </div>
          </div>

          {/* Body */}
          <div className="p-8">
            <p className="text-muted-foreground text-sm mb-8">
              {isFinanceExecutive
                ? "Please select your region and company. All data will be scoped to the selected company."
                : "Please select the region you want to work in. You can switch context any time from the top navigation bar."}
            </p>

            {/* Region picker */}
            {showRegionPicker ? (
              <PickerCard
                title="Region"
                icon={<MapPin className="w-4 h-4" />}
                items={availableRegions.map((r: RegionOption) => ({
                  id: r.id,
                  label: r.name,
                  sub: r.id,
                }))}
                selected={selectedRegion}
                onSelect={(v) => setSelectedRegion(v as string)}
              />
            ) : (
              availableRegions.length === 1 && (
                <div className="rounded-xl border border-border bg-muted/30 px-4 py-3 flex items-center gap-3">
                  <MapPin className="w-4 h-4 text-muted-foreground shrink-0" />
                  <div>
                    <p className="text-xs text-muted-foreground">Region</p>
                    <p className="text-sm font-medium">{availableRegions[0].name}</p>
                  </div>
                </div>
              )
            )}

            {/* Company picker — Finance Executive only, shown after region is chosen */}
            {isFinanceExecutive && selectedRegion && (
              <div className="mt-6">
                {companiesForRegion.length === 0 ? (
                  <div className="rounded-xl border border-border bg-muted/30 px-4 py-3 text-sm text-muted-foreground flex items-center gap-2">
                    <Building2 className="w-4 h-4 shrink-0" />
                    No companies assigned for this region. Contact your administrator.
                  </div>
                ) : companiesForRegion.length === 1 ? (
                  <div className="rounded-xl border border-border bg-muted/30 px-4 py-3 flex items-center gap-3">
                    <Building2 className="w-4 h-4 text-muted-foreground shrink-0" />
                    <div>
                      <p className="text-xs text-muted-foreground">Company</p>
                      <p className="text-sm font-medium">{companiesForRegion[0].name}</p>
                      <p className="text-xs text-muted-foreground">{companiesForRegion[0].code}</p>
                    </div>
                  </div>
                ) : (
                  <PickerCard
                    title="Company"
                    icon={<Building2 className="w-4 h-4" />}
                    items={companiesForRegion.map(c => ({
                      id:    c.id,
                      label: c.name,
                      sub:   `${c.code} · ${c.region}`,
                    }))}
                    selected={selectedCompany?.id ?? null}
                    onSelect={id => {
                      const co = companiesForRegion.find(c => c.id === id) ?? null;
                      setSelectedCompanyState(co);
                    }}
                  />
                )}
              </div>
            )}

            {error && (
              <p className="mt-4 text-sm text-destructive bg-destructive/10 rounded-lg px-3 py-2">{error}</p>
            )}

            <div className="mt-8 flex items-center gap-3">
              <button
                onClick={handleContinue}
                disabled={!canContinue || loading}
                className="flex-1 h-11 rounded-lg text-white text-sm font-semibold flex items-center justify-center gap-2 transition-all hover:opacity-90 active:scale-[0.99] disabled:opacity-40 disabled:cursor-not-allowed"
                style={{ background: `linear-gradient(90deg, ${SIDEBAR_BG} 0%, ${NAV_END} 100%)` }}
              >
                {loading ? (
                  <><Loader2 className="w-4 h-4 animate-spin" /> Setting context…</>
                ) : (
                  <>Continue to Dashboard <ArrowRight className="w-4 h-4" /></>
                )}
              </button>
              {allowCancel && (
                <button
                  onClick={() => navigate(-1)}
                  className="h-11 px-5 rounded-lg border border-border text-sm text-muted-foreground hover:bg-muted transition-colors"
                >
                  Cancel
                </button>
              )}
            </div>
          </div>

          {/* Footer */}
          <div className="px-8 pb-6 flex items-center gap-4 text-xs text-muted-foreground border-t border-border pt-4">
            <span className="flex items-center gap-1"><Globe2 className="w-3 h-3" /> ducont.com</span>
            <span>·</span>
            <span>Multi-Region Platform</span>
          </div>
        </div>
      </div>
    </div>
  );
}

// ─── Picker card ─────────────────────────────────────────────────────────────

interface PickerItem { id: number | string; label: string; sub?: string }

function PickerCard({
  title, icon, items, selected, onSelect,
}: {
  title: string;
  icon: React.ReactNode;
  items: PickerItem[];
  selected: number | string | null;
  onSelect: (id: number | string) => void;
}) {
  return (
    <div>
      <div className="flex items-center gap-2 mb-3 text-sm font-semibold text-foreground">
        {icon}
        {title}
      </div>
      <div className="rounded-xl border border-border overflow-hidden divide-y divide-border">
        {items.map((item) => {
          const active = selected === item.id;
          return (
            <button
              key={item.id}
              onClick={() => onSelect(item.id)}
              className={`w-full flex items-center justify-between px-4 py-3 text-left transition-colors ${
                active
                  ? "bg-primary/8 text-foreground"
                  : "bg-white hover:bg-muted/40 text-foreground"
              }`}
            >
              <div>
                <p className="text-sm font-medium leading-tight">{item.label}</p>
                {item.sub && <p className="text-xs text-muted-foreground mt-0.5">{item.sub}</p>}
              </div>
              <div
                className={`w-4 h-4 rounded-full border-2 flex items-center justify-center shrink-0 transition-colors ${
                  active ? "border-primary bg-primary" : "border-border"
                }`}
                style={active ? { background: "hsl(211, 70%, 35%)", borderColor: "hsl(211, 70%, 35%)" } : {}}
              >
                {active && <div className="w-1.5 h-1.5 rounded-full bg-white" />}
              </div>
            </button>
          );
        })}
      </div>
    </div>
  );
}
