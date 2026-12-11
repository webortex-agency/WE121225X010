import React from 'react';
import Icon from '../../../components/AppIcon';
import { motion } from 'framer-motion';

const roles = [
  {
    role: 'admin',
    label: 'Administrator',
    icon: 'Settings',
    description: 'Manage movies, exhibitors, entries and billing.',
    tone: 'bg-[#EEE8FF] text-[#6454D8]',
  },
  {
    role: 'exhibitor',
    label: 'Exhibitor',
    icon: 'Building2',
    description: 'Submit daily show entries and view your ledger.',
    tone: 'bg-[#FFE1DB] text-[#C92A20]',
  },
  {
    role: 'manager',
    label: 'Movie manager',
    icon: 'Clapperboard',
    description: 'Track collections and performance for your movie.',
    tone: 'bg-[#DDF5E6] text-[#157A4B]',
  },
  {
    role: 'producer',
    label: 'Producer',
    icon: 'Film',
    description: 'Review verified books for your assigned release.',
    tone: 'bg-[#FDF0DC] text-[#A96A18]',
  },
  {
    role: 'founder',
    label: 'Founder',
    icon: 'Crown',
    description: 'Onboard distributors and monitor the billing meter.',
    tone: 'bg-[#111111] text-white',
  },
];

const RoleSelection = ({ onSelectRole }) => {
  return (
    <div className="w-full">
      <div className="space-y-2.5">
        {roles.map((item, index) => (
          <motion.div
            key={item.role}
            initial={{ opacity: 0, y: 12 }}
            animate={{ opacity: 1, y: 0 }}
            transition={{ duration: 0.28, delay: index * 0.05 }}
          >
            <button
              type="button"
              onClick={() => onSelectRole(item.role)}
              className="group flex w-full items-center gap-4 rounded-[20px] border border-[#EDE7DC] bg-[#FBF8F2] px-4 py-3.5 text-left transition-all duration-200 hover:-translate-y-0.5 hover:border-[#111111]/20 hover:bg-white hover:shadow-card focus:outline-none focus:ring-2 focus:ring-[#111111]/20"
            >
              <span className={`flex h-11 w-11 shrink-0 items-center justify-center rounded-2xl ${item.tone}`}>
                <Icon name={item.icon} size={19} />
              </span>
              <span className="min-w-0 flex-1">
                <span className="block text-sm font-semibold text-[#111111]">{item.label}</span>
                <span className="mt-0.5 block text-xs leading-relaxed text-[#8A7F6F]">{item.description}</span>
              </span>
              <span className="flex h-8 w-8 shrink-0 items-center justify-center rounded-full border border-[#E2D9CB] bg-white text-[#8A7F6F] transition-colors group-hover:border-[#111111] group-hover:text-[#111111]">
                <Icon name="ArrowUpRight" size={15} />
              </span>
            </button>
          </motion.div>
        ))}
      </div>
    </div>
  );
};

export default RoleSelection;
