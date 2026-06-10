import {
  Select, SelectContent, SelectItem, SelectTrigger, SelectValue,
} from "@/components/ui/select";

interface Company { id: number; code: string; name: string }

interface Props {
  companies: Company[];
  value: number | null;
  onChange: (id: number | null) => void;
}

/** Company dropdown for Finance Executive screens. Hidden when only one company. */
export function CompanyFilter({ companies, value, onChange }: Props) {
  if (companies.length <= 1) return null;

  return (
    <Select
      value={value !== null ? String(value) : "all"}
      onValueChange={v => onChange(v === "all" ? null : Number(v))}
    >
      <SelectTrigger className="w-52 h-8 text-xs">
        <SelectValue />
      </SelectTrigger>
      <SelectContent>
        <SelectItem value="all" className="text-xs">All Companies</SelectItem>
        {companies.map(c => (
          <SelectItem key={c.id} value={String(c.id)} className="text-xs">
            {c.code} — {c.name}
          </SelectItem>
        ))}
      </SelectContent>
    </Select>
  );
}
