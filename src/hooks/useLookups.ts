import { useQuery } from "@tanstack/react-query";
import { lookupApi, LookupData } from "@/lib/api";

const EMPTY: LookupData = {
  regions: [],
  currencies: [],
  countries: [],
  lobs: [],
  departments: [],
  designations: [],
  roles: [],
  industries: [],
  role_designations: {},
};

export function useLookups(): LookupData {
  const { data = EMPTY } = useQuery({
    queryKey: ["lookups"],
    queryFn: lookupApi.get,
    staleTime: 0,
  });
  return data;
}
