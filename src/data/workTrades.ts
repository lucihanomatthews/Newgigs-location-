export interface WorkTradeGroup {
  category: string;
  trades: string[];
}

export const WORK_TRADE_GROUPS: WorkTradeGroup[] = [
  {
    category: 'Construction & Building',
    trades: [
      'Bricklayer',
      'Carpenter',
      'Concrete Finisher',
      'Demolition Worker',
      'Drywall Installer',
      'Electrician',
      'General Contractor',
      'Mason',
      'Plasterer',
      'Roofer',
      'Scaffolder',
      'Steelworker',
      'Stonemason',
      'Tiler',
      'Welder',
    ],
  },
  {
    category: 'Home & Property Maintenance',
    trades: [
      'Appliance Repair Technician',
      'Cleaner',
      'Glazier',
      'Handyman',
      'Housekeeper',
      'HVAC Technician',
      'Locksmith',
      'Painter & Decorator',
      'Pest Control Technician',
      'Plumber',
      'Pool Technician',
      'Window Cleaner',
    ],
  },
  {
    category: 'Outdoor & Grounds',
    trades: [
      'Arborist',
      'Excavator Operator',
      'Fencer',
      'Gardener',
      'Landscaper',
      'Lawn Care Specialist',
      'Tree Surgeon',
    ],
  },
  {
    category: 'Automotive & Mechanical',
    trades: [
      'Auto Electrician',
      'Auto Mechanic',
      'Body Shop Technician',
      'Heavy Equipment Mechanic',
      'Tire Technician',
      'Tow Truck Driver',
    ],
  },
  {
    category: 'Transport & Logistics',
    trades: [
      'Courier',
      'Delivery Driver',
      'Forklift Operator',
      'Mover',
      'Truck Driver',
      'Warehouse Associate',
    ],
  },
  {
    category: 'Hospitality & Food',
    trades: [
      'Baker',
      'Barista',
      'Bartender',
      'Butcher',
      'Chef',
      'Cook',
      'Dishwasher',
      'Event Staff',
      'Waiter / Waitress',
    ],
  },
  {
    category: 'Care & Personal Services',
    trades: [
      'Barber',
      'Caregiver',
      'Childcare Provider',
      'Cosmetologist',
      'Fitness Trainer',
      'Hairstylist',
      'Massage Therapist',
      'Nail Technician',
      'Tailor',
    ],
  },
  {
    category: 'Tech & General Services',
    trades: [
      'Administrative Assistant',
      'Bookkeeper',
      'Graphic Designer',
      'IT Technician',
      'Photographer',
      'Sales Representative',
      'Security Guard',
      'Tutor',
      'Videographer',
      'Web Developer',
    ],
  },
];

export const ALL_WORK_TRADES: string[] = WORK_TRADE_GROUPS.flatMap((g) => g.trades);
