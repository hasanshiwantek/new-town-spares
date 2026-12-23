// components/DataColumn.tsx
import React from "react";

type DataColumnProps = {
  title: string;
  items: React.ReactNode[];
  className?: string;
};

const DataColumn: React.FC<DataColumnProps> = ({ title, items, className }) => {
  return (
    <div className={` w-full border rounded-md border-info-border ${className}`}>
      <div className="bg-surface-muted text-text-charcoal-alt  font-semibold text-lg px-2 py-2 rounded-t-md border border-b-0 whitespace-nowrap">
        {title}
      </div>
      <div className="border rounded-b-md divide-info-border divide-y text-lg whitespace-nowrap">
        {items.map((item, i) => (
          <div key={i} className="px-4 py-2 text-gray-900 ">
            {item || "-"}
          </div>
        ))}
      </div>
    </div>
  );
};

export default DataColumn;
