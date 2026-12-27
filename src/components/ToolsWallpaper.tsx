import React from 'react';
import {
  Axe,
  Cog,
  Drill,
  Hammer,
  HardHat,
  Nut,
  Paintbrush,
  PenTool,
  Pickaxe,
  Plug,
  Ruler,
  Scissors,
  Shovel,
  Wrench,
} from 'lucide-react';

interface FloatingTool {
  id: number;
  Icon: React.ComponentType<{ className?: string }>;
  top: string;
  left: string;
  size: string;
  rotate: string;
  blur: string;
  opacity: string;
}

const FLOATING_TOOLS: FloatingTool[] = [
  { id: 1, Icon: Wrench, top: '4%', left: '6%', size: 'h-20 w-20', rotate: '-rotate-24', blur: 'blur-[2.5px]', opacity: 'opacity-[0.20]' },
  { id: 2, Icon: Hammer, top: '9%', left: '28%', size: 'h-16 w-16', rotate: 'rotate-18', blur: 'blur-[3px]', opacity: 'opacity-[0.16]' },
  { id: 3, Icon: Drill, top: '6%', left: '58%', size: 'h-24 w-24', rotate: '-rotate-12', blur: 'blur-[4px]', opacity: 'opacity-[0.15]' },
  { id: 4, Icon: Scissors, top: '12%', left: '84%', size: 'h-18 w-18', rotate: 'rotate-45', blur: 'blur-[2px]', opacity: 'opacity-[0.18]' },
  { id: 5, Icon: Paintbrush, top: '26%', left: '14%', size: 'h-14 w-14', rotate: 'rotate-30', blur: 'blur-[2px]', opacity: 'opacity-[0.17]' },
  { id: 6, Icon: Cog, top: '24%', left: '42%', size: 'h-28 w-28', rotate: 'rotate-12', blur: 'blur-[4.5px]', opacity: 'opacity-[0.13]' },
  { id: 7, Icon: Ruler, top: '29%', left: '72%', size: 'h-20 w-20', rotate: '-rotate-40', blur: 'blur-[3px]', opacity: 'opacity-[0.16]' },
  { id: 8, Icon: HardHat, top: '38%', left: '90%', size: 'h-16 w-16', rotate: 'rotate-15', blur: 'blur-[2.5px]', opacity: 'opacity-[0.18]' },
  { id: 9, Icon: Shovel, top: '48%', left: '4%', size: 'h-24 w-24', rotate: 'rotate-25', blur: 'blur-[3.5px]', opacity: 'opacity-[0.16]' },
  { id: 10, Icon: Nut, top: '46%', left: '31%', size: 'h-14 w-14', rotate: '-rotate-18', blur: 'blur-[2px]', opacity: 'opacity-[0.18]' },
  { id: 11, Icon: Plug, top: '53%', left: '61%', size: 'h-20 w-20', rotate: 'rotate-35', blur: 'blur-[3.5px]', opacity: 'opacity-[0.15]' },
  { id: 12, Icon: Axe, top: '56%', left: '82%', size: 'h-18 w-18', rotate: '-rotate-28', blur: 'blur-[2.5px]', opacity: 'opacity-[0.17]' },
  { id: 13, Icon: PenTool, top: '69%', left: '19%', size: 'h-16 w-16', rotate: '-rotate-15', blur: 'blur-[2.5px]', opacity: 'opacity-[0.17]' },
  { id: 14, Icon: Pickaxe, top: '71%', left: '48%', size: 'h-24 w-24', rotate: 'rotate-20', blur: 'blur-[4px]', opacity: 'opacity-[0.14]' },
  { id: 15, Icon: Wrench, top: '76%', left: '76%', size: 'h-16 w-16', rotate: 'rotate-55', blur: 'blur-[2px]', opacity: 'opacity-[0.18]' },
  { id: 16, Icon: Hammer, top: '86%', left: '7%', size: 'h-18 w-18', rotate: '-rotate-32', blur: 'blur-[3px]', opacity: 'opacity-[0.16]' },
  { id: 17, Icon: Cog, top: '88%', left: '36%', size: 'h-20 w-20', rotate: '-rotate-10', blur: 'blur-[3.5px]', opacity: 'opacity-[0.15]' },
  { id: 18, Icon: Paintbrush, top: '85%', left: '64%', size: 'h-16 w-16', rotate: 'rotate-24', blur: 'blur-[2.5px]', opacity: 'opacity-[0.17]' },
  { id: 19, Icon: Drill, top: '91%', left: '89%', size: 'h-20 w-20', rotate: '-rotate-22', blur: 'blur-[3.5px]', opacity: 'opacity-[0.15]' },
  { id: 20, Icon: Ruler, top: '16%', left: '93%', size: 'h-14 w-14', rotate: 'rotate-12', blur: 'blur-[2px]', opacity: 'opacity-[0.16]' },
  { id: 21, Icon: Nut, top: '64%', left: '8%', size: 'h-12 w-12', rotate: 'rotate-40', blur: 'blur-[2px]', opacity: 'opacity-[0.17]' },
];

export function ToolsWallpaper() {
  return (
    <div
      aria-hidden="true"
      className="pointer-events-none fixed inset-0 z-0 overflow-hidden bg-gradient-to-br from-[#e2e5ea] via-[#d5d9e0] to-[#c9ced6]"
    >
      {FLOATING_TOOLS.map(({ id, Icon, top, left, size, rotate, blur, opacity }) => (
        <span
          key={id}
          style={{ top, left }}
          className={`absolute -translate-x-1/2 -translate-y-1/2 text-slate-700 ${rotate} ${blur} ${opacity}`}
        >
          <Icon className={`${size} stroke-[1.6]`} />
        </span>
      ))}
    </div>
  );
}
