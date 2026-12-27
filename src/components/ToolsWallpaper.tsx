import React from 'react';
import {
  BookOpen,
  Briefcase,
  Car,
  ChefHat,
  Hammer,
  Laptop,
  Leaf,
  Package,
  Paintbrush,
  Scissors,
  Sparkles,
  Wrench,
  Zap,
} from 'lucide-react';

const WALLPAPER_ICONS = [
  Wrench,
  Hammer,
  Paintbrush,
  Zap,
  Leaf,
  Package,
  Car,
  Scissors,
  Laptop,
  Sparkles,
  ChefHat,
  BookOpen,
  Briefcase,
];

const ROTATIONS = [-18, 12, -8, 22, -24, 10, -14, 18, -10, 16, -20, 8, -12];

export function ToolsWallpaper() {
  const tiles = React.useMemo(() => {
    const items: Array<{ id: number; Icon: React.ComponentType<{ className?: string }>; rotate: number }> = [];
    const total = 96;
    for (let i = 0; i < total; i++) {
      items.push({
        id: i,
        Icon: WALLPAPER_ICONS[(i * 3 + Math.floor(i / 6)) % WALLPAPER_ICONS.length],
        rotate: ROTATIONS[i % ROTATIONS.length],
      });
    }
    return items;
  }, []);

  return (
    <div
      aria-hidden="true"
      className="pointer-events-none fixed inset-0 z-0 overflow-hidden bg-slate-100 select-none"
    >
      <div className="grid h-[120%] w-[120%] -translate-x-[10%] -translate-y-[10%] grid-cols-6 gap-6 p-4 opacity-[0.08] sm:grid-cols-8 md:grid-cols-10 lg:grid-cols-12">
        {tiles.map(({ id, Icon, rotate }) => (
          <div
            key={id}
            style={{ transform: `rotate(${rotate}deg)` }}
            className="flex items-center justify-center text-slate-900"
          >
            <Icon className="h-7 w-7 stroke-[1.5]" />
          </div>
        ))}
      </div>
    </div>
  );
}
