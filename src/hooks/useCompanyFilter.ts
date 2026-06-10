import { useState, useEffect, useMemo } from 'react';
import { useApp } from '@/contexts/AppContext';
import type { CompanyOption } from '@/lib/api';

export function useCompanyFilter() {
  const { availableCompanies, activeRegionId, activeCompanyId } = useApp();

  // Allocation companies visible in the active region
  const companies = useMemo<CompanyOption[]>(
    () => availableCompanies.filter(
      c => !activeRegionId || activeRegionId === 'all' || c.region === activeRegionId
    ),
    [availableCompanies, activeRegionId]
  );

  // Per-screen selected company; initialised from global context selection
  const [selectedId, setSelectedId] = useState<number | null>(activeCompanyId);

  // Keep in sync when global context switches (e.g. user hits "Switch Context")
  useEffect(() => { setSelectedId(activeCompanyId); }, [activeCompanyId]);

  return { companies, selectedId, setSelectedId };
}
