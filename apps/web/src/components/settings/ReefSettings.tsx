import type { CSSProperties } from "react";
import { useGT } from "gt-react";
import { DraftReef } from "../chat/reef/DraftReef";
import {
  lightingModes,
  MAX_LIGHT,
  MAX_MINNOWS,
  reefDefaults,
  useReefPreferences,
  type ReefPreferences,
} from "../chat/reef/preferences";
import { Select, SelectItem, SelectPopup, SelectTrigger, SelectValue } from "../ui/select";
import { Switch } from "../ui/switch";
import { SettingResetButton, SettingsRow, SettingsSection } from "./settingsLayout";
import { useSearchableSetting } from "./settingsSearch";

function ReefSlider({
  id,
  label,
  value,
  max,
  step,
  suffix,
  disabled,
  onChange,
}: {
  id: string;
  label: string;
  value: number;
  max: number;
  step: number;
  suffix?: string;
  disabled?: boolean;
  onChange: (next: number) => void;
}) {
  const ratio = value / max;
  const style = {
    "--settings-slider-progress": `${ratio * 100}%`,
    "--settings-slider-fill-offset": `${0.5 - ratio}rem`,
  } as CSSProperties;
  return (
    <div className="flex w-full items-center gap-3 sm:w-52">
      <output
        className="min-w-12 rounded-md bg-muted px-2 py-1 text-center font-mono text-xs font-medium tabular-nums text-foreground"
        htmlFor={id}
      >
        {value}
        {suffix}
      </output>
      <input
        aria-label={label}
        className="settings-slider min-w-0 flex-1"
        id={id}
        type="range"
        min={0}
        max={max}
        step={step}
        value={value}
        disabled={disabled}
        style={style}
        onChange={(event) => onChange(event.currentTarget.valueAsNumber)}
      />
    </div>
  );
}

export function ReefSettings() {
  const gt = useGT();
  const searchableSetting = useSearchableSetting();
  const [settings, save] = useReefPreferences();
  const update = (patch: Partial<ReefPreferences>) =>
    save((previous) => ({ ...previous, ...patch }));
  const modes = {
    off: gt`Off`,
    glint: gt`Glint`,
    depth: gt`Depth`,
    caustics: gt`Caustics`,
  };
  const description = {
    off: gt`Keep the original shading without extra light effects.`,
    glint: gt`Individual scales catch the light as the koi turn.`,
    depth: gt`Light the edges of the fins and cast shadows on the grid.`,
    caustics: gt`Bands of light move across the koi and the pond.`,
  };
  const reset = (key: keyof ReefPreferences, label: string) =>
    settings[key] !== reefDefaults[key] ? (
      <SettingResetButton
        ariaLabel={gt`Reset ${{ title: label }} to default`}
        onClick={() => update({ [key]: reefDefaults[key] })}
      />
    ) : null;
  const lighting = gt`Lighting`;
  const intensity = gt`Light intensity`;
  const minnows = gt`Minnow count`;
  const wakes = gt`Tail wakes`;
  const shoal = gt`School interaction`;
  return (
    <SettingsSection
      {...searchableSetting("reef")}
      description={gt`Customize the pond on the new thread screen for this device.`}
    >
      <div className="relative h-64 overflow-hidden rounded-t-xl bg-background sm:h-72">
        <DraftReef active preview />
      </div>
      <SettingsRow
        devicePreference
        title={lighting}
        description={description[settings.lighting]}
        resetAction={reset("lighting", lighting)}
        control={
          <div className="w-full sm:w-40">
            <Select
              value={settings.lighting}
              onValueChange={(value) => {
                const mode = lightingModes.find((item) => item === value);
                if (mode) update({ lighting: mode });
              }}
            >
              <SelectTrigger size="sm" className="w-full min-w-0" aria-label={lighting}>
                <SelectValue>{modes[settings.lighting]}</SelectValue>
              </SelectTrigger>
              <SelectPopup align="end" alignItemWithTrigger={false}>
                {lightingModes.map((mode) => (
                  <SelectItem key={mode} value={mode}>
                    {modes[mode]}
                  </SelectItem>
                ))}
              </SelectPopup>
            </Select>
          </div>
        }
      />
      <SettingsRow
        devicePreference
        title={intensity}
        resetAction={reset("intensity", intensity)}
        control={
          <ReefSlider
            id="reef-intensity"
            label={intensity}
            value={settings.intensity}
            max={MAX_LIGHT}
            step={5}
            suffix="%"
            disabled={settings.lighting === "off"}
            onChange={(value) => update({ intensity: value })}
          />
        }
      />
      <SettingsRow
        devicePreference
        title={minnows}
        resetAction={reset("minnows", minnows)}
        control={
          <ReefSlider
            id="reef-minnows"
            label={minnows}
            value={settings.minnows}
            max={MAX_MINNOWS}
            step={12}
            onChange={(value) => update({ minnows: value })}
          />
        }
      />
      <SettingsRow
        devicePreference
        title={wakes}
        description={gt`Leave faint trails behind each tail stroke.`}
        resetAction={reset("wakes", wakes)}
        control={
          <Switch
            aria-label={wakes}
            checked={settings.wakes}
            onCheckedChange={(checked) => update({ wakes: checked })}
          />
        }
      />
      <SettingsRow
        devicePreference
        title={shoal}
        description={gt`Minnows part around passing koi and regroup behind them.`}
        resetAction={reset("shoal", shoal)}
        control={
          <Switch
            aria-label={shoal}
            checked={settings.shoal}
            onCheckedChange={(checked) => update({ shoal: checked })}
          />
        }
      />
    </SettingsSection>
  );
}
