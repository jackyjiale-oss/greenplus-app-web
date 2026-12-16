import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { useDebouncedUrlSearch } from '@/hooks/use-debounced-url-search';

export interface TextFilterProps {
  id: string;
  label: string;
  /** The value in the URL. */
  value: string | undefined;
  /** Called with the trimmed text 300 ms after typing stops. */
  onCommit: (value: string) => void;
}

/** A free-text filter whose value lives in the URL: the box keeps what is typed, the URL follows. */
export function TextFilter({ id, label, value, onCommit }: TextFilterProps) {
  const [typed, setTyped] = useDebouncedUrlSearch(value, onCommit);
  return (
    <div className="grid min-w-44 gap-2">
      <Label htmlFor={id}>{label}</Label>
      <Input
        id={id}
        type="text"
        autoComplete="off"
        value={typed}
        onChange={(event) => {
          setTyped(event.target.value);
        }}
      />
    </div>
  );
}
