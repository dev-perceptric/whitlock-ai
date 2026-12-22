import { Search } from "lucide-react";

/** The text part of a filter form. The magnifier is the button that sends it, so the form needs no other. */
export function SearchBox({ value, placeholder, label }: { value: string; placeholder: string; label: string }) {
  return (
    <div className="search-box">
      <button type="submit" aria-label="Search">
        <Search size={15} />
      </button>
      <input type="search" name="q" defaultValue={value} placeholder={placeholder} aria-label={label} />
    </div>
  );
}
