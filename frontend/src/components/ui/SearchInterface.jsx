import { useEffect, useRef, useState } from 'react';
import Icon from '../AppIcon';

const SearchInterface = ({ placeholder = 'Search…', onSearch, className = '' }) => {
  const [value, setValue] = useState('');
  const timer = useRef(null);

  useEffect(() => () => clearTimeout(timer.current), []);

  const handleChange = (event) => {
    const next = event.target.value;
    setValue(next);
    clearTimeout(timer.current);
    timer.current = setTimeout(() => onSearch?.(next.trim()), 250);
  };

  return (
    <div className={`relative ${className}`}>
      <Icon name="Search" size={17} className="pointer-events-none absolute left-4 top-1/2 -translate-y-1/2 text-[#A79B88]" />
      <input
        type="search"
        value={value}
        onChange={handleChange}
        placeholder={placeholder}
        className="h-11 w-full rounded-full border border-[#E2D9CB] bg-white pl-11 pr-4 text-sm text-[#111111] placeholder:text-[#A79B88] focus:border-[#111111] focus:outline-none focus:ring-2 focus:ring-[#111111]/10"
      />
    </div>
  );
};

export default SearchInterface;
