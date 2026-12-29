import type { ReactNode } from 'react';
import { motion } from 'motion/react';
import * as AlertDialog from '@radix-ui/react-alert-dialog';
import * as Switch from '@radix-ui/react-switch';
import * as Tooltip from '@radix-ui/react-tooltip';
import { cn } from '@/lib/cn';
import type { AccentTokens } from '@/lib/accent';

export function SectionLabel({
  children,
  meta,
  className,
}: {
  children: ReactNode;
  meta?: ReactNode;
  className?: string;
}) {
  return (
    <div className={cn('flex items-center justify-between gap-2', className)}>
      <span className="text-[11px] font-medium uppercase ink-3">{children}</span>
      {meta && <span className="font-mono text-[11px] ink-3 tabular-nums">{meta}</span>}
    </div>
  );
}

export function SegmentedControl<T extends string>({
  options,
  value,
  onChange,
  layoutGroupId,
  size = 'sm',
  className,
}: {
  options: Array<{ id: T; label: string; icon?: ReactNode }>;
  value: T;
  onChange: (next: T) => void;
  layoutGroupId: string;
  size?: 'xs' | 'sm';
  className?: string;
}) {
  return (
    <div
      role="tablist"
      className={cn(
        'inline-flex items-center gap-0.5 rounded-[10px] border border-hairline surface-inset p-0.5',
        className
      )}
    >
      {options.map((opt) => {
        const active = value === opt.id;
        return (
          <button
            key={opt.id}
            role="tab"
            type="button"
            aria-selected={active}
            onClick={() => onChange(opt.id)}
            className={cn(
              'novva-press focus-ring relative inline-flex items-center gap-1.5 rounded-[8px] font-medium outline-none',
              size === 'xs' ? 'px-2 py-1 text-[11px]' : 'px-2.5 py-1.5 text-xs',
              active ? 'ink-1' : 'ink-3 hover-ink-1'
            )}
          >
            {active && (
              <motion.span
                layoutId={layoutGroupId}
                transition={{ type: 'spring', stiffness: 460, damping: 36 }}
                className="absolute inset-0 rounded-[8px] border border-hairline-strong surface-raised"
              />
            )}
            {opt.icon && <span className="relative z-10">{opt.icon}</span>}
            <span className="relative z-10">{opt.label}</span>
          </button>
        );
      })}
    </div>
  );
}

export function PrecisionSlider({
  value,
  min = 0,
  max = 100,
  step = 1,
  onChange,
  accent,
  ariaLabel,
  disabled,
}: {
  value: number;
  min?: number;
  max?: number;
  step?: number;
  onChange: (val: number) => void;
  accent: AccentTokens;
  ariaLabel: string;
  disabled?: boolean;
}) {
  const pct = Math.max(0, Math.min(100, ((value - min) / (max - min || 1)) * 100));

  return (
    <div
      className={cn(
        'focus-within-ring relative flex h-6 flex-1 items-center rounded-full px-0.5',
        disabled && 'opacity-40'
      )}
    >
      <div className="relative h-1 w-full overflow-hidden rounded-full bg-track">
        <div
          className={cn('h-full rounded-full', accent.dot)}
          style={{ width: `${pct}%` }}
        />
      </div>
      <div
        className="pointer-events-none absolute top-1/2 size-3 -translate-x-1/2 -translate-y-1/2 rounded-full border border-hairline-strong control-contrast shadow-sm"
        style={{ left: `${pct}%` }}
      />
      <input
        type="range"
        min={min}
        max={max}
        step={step}
        value={value}
        disabled={disabled}
        aria-label={ariaLabel}
        onChange={(e) => onChange(Number(e.target.value))}
        className="absolute inset-0 h-full w-full cursor-pointer opacity-0"
      />
    </div>
  );
}

export function ToggleSwitch({
  label,
  detail,
  checked,
  accent,
  onCheckedChange,
}: {
  label: string;
  detail?: string;
  checked: boolean;
  accent: AccentTokens;
  onCheckedChange: (checked: boolean) => void;
}) {
  return (
    <div className="flex items-center justify-between gap-3 py-1.5">
      <div className="min-w-0">
        <div className="text-xs font-medium ink-1">{label}</div>
        {detail && <div className="truncate text-[11px] ink-3">{detail}</div>}
      </div>
      <Switch.Root
        checked={checked}
        onCheckedChange={onCheckedChange}
        aria-label={label}
        className={cn(
          'focus-ring relative h-5 w-9 shrink-0 rounded-full border border-hairline transition-colors',
          checked ? accent.dot : 'bg-track'
        )}
      >
        <Switch.Thumb className="block size-3.5 translate-x-0.5 rounded-full control-contrast shadow-xs transition-transform data-[state=checked]:translate-x-4" />
      </Switch.Root>
    </div>
  );
}

export function IconAction({
  label,
  onClick,
  active,
  danger,
  accent,
  size = 'sm',
  children,
}: {
  label: string;
  onClick: () => void;
  active?: boolean;
  danger?: boolean;
  accent: AccentTokens;
  size?: 'xs' | 'sm';
  children: ReactNode;
}) {
  return (
    <Tooltip.Root>
      <Tooltip.Trigger asChild>
        <button
          type="button"
          onClick={onClick}
          aria-label={label}
          className={cn(
            'novva-press focus-ring inline-flex shrink-0 items-center justify-center rounded-lg border outline-none',
            size === 'xs' ? 'size-7' : 'size-8',
            active
              ? cn('border-transparent', accent.bgSolid)
              : danger
                ? 'border-hairline surface-inset ink-3 hover:border-rose-500/40 hover:text-rose-400'
                : 'border-hairline surface-panel ink-2 hover:border-hairline-strong hover-ink-1'
          )}
        >
          {children}
        </button>
      </Tooltip.Trigger>
      <Tooltip.Portal>
        <Tooltip.Content
          sideOffset={6}
          className="z-50 rounded-lg border border-hairline-strong surface-raised px-2 py-1 text-[11px] ink-1 shadow-lg"
        >
          {label}
        </Tooltip.Content>
      </Tooltip.Portal>
    </Tooltip.Root>
  );
}

export function ConfirmDialog({
  open,
  onOpenChange,
  title,
  description,
  confirmLabel,
  destructive,
  accent,
  onConfirm,
}: {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  title: string;
  description: string;
  confirmLabel: string;
  destructive?: boolean;
  accent: AccentTokens;
  onConfirm: () => void;
}) {
  return (
    <AlertDialog.Root open={open} onOpenChange={onOpenChange}>
      <AlertDialog.Portal>
        <AlertDialog.Overlay className="fixed inset-0 z-50 bg-black/75" />
        <AlertDialog.Content className="fixed left-1/2 top-1/2 z-50 w-[min(92vw,376px)] -translate-x-1/2 -translate-y-1/2 rounded-2xl border border-hairline-strong surface-bezel p-5 shadow-2xl">
          <AlertDialog.Title className="text-sm font-semibold ink-1 text-balance">
            {title}
          </AlertDialog.Title>
          <AlertDialog.Description className="mt-1.5 text-xs leading-relaxed ink-2 text-pretty">
            {description}
          </AlertDialog.Description>
          <div className="mt-5 flex justify-end gap-2">
            <AlertDialog.Cancel asChild>
              <button
                type="button"
                className="novva-press focus-ring rounded-lg border border-hairline surface-panel px-3 py-1.5 text-xs font-medium ink-2 hover-ink-1"
              >
                Cancelar
              </button>
            </AlertDialog.Cancel>
            <AlertDialog.Action asChild>
              <button
                type="button"
                onClick={onConfirm}
                className={cn(
                  'novva-press rounded-lg px-3 py-1.5 text-xs font-medium',
                  destructive
                    ? 'bg-rose-500 text-white hover:bg-rose-400'
                    : accent.bgSolid
                )}
              >
                {confirmLabel}
              </button>
            </AlertDialog.Action>
          </div>
        </AlertDialog.Content>
      </AlertDialog.Portal>
    </AlertDialog.Root>
  );
}
