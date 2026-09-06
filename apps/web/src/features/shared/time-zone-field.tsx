import { Field } from '@/components/ui/field';
import { Input } from '@/components/ui/input';
const zones = [
  'Asia/Manila',
  'UTC',
  'Asia/Singapore',
  'Asia/Tokyo',
  'Europe/London',
  'Europe/Paris',
  'America/New_York',
  'America/Los_Angeles',
  'Australia/Sydney',
];
export function TimeZoneField({
  value,
  onChange,
  disabled,
  id = 'time-zone',
}: {
  value: string;
  onChange: (value: string) => void;
  disabled?: boolean;
  id?: string;
}) {
  return (
    <Field
      htmlFor={id}
      label="Time zone"
      hint="Use an IANA zone, such as Asia/Manila. Scheduled dates follow this zone."
    >
      <Input
        id={id}
        list={`${id}-options`}
        value={value}
        onChange={(event) => onChange(event.target.value)}
        disabled={disabled}
        autoComplete="off"
      />
      <datalist id={`${id}-options`}>
        {zones.map((zone) => (
          <option key={zone} value={zone} />
        ))}
      </datalist>
    </Field>
  );
}
