import type { PriceTier } from "@/utils/product";
import ProductPrice from "../productprice/ProductPrice";

const BulkPricing = ({ tiers }: { tiers: PriceTier[] }) => {
  if (!tiers.length) return null;
  return (
    <div className="mt-4 text-[14px] leading-[21px] text-text-secondary">
      <p className="mb-1 font-semibold">Buy in bulk and save</p>
      <table className="w-full border border-line text-left">
        <thead className="bg-surface-muted">
          <tr>
            <th className="px-3 py-1.5 font-medium">Quantity</th>
            <th className="px-3 py-1.5 font-medium">Price each</th>
          </tr>
        </thead>
        <tbody>
          {tiers.map((tier) => (
            <tr key={tier.minQuantity} className="border-t border-line">
              <td className="px-3 py-1.5">
                {!tier.maxQuantity
                  ? `${tier.minQuantity} or more`
                  : tier.maxQuantity === tier.minQuantity
                    ? tier.minQuantity
                    : `${tier.minQuantity} - ${tier.maxQuantity}`}
              </td>
              <td className="px-3 py-1.5">
                <ProductPrice
                  price={Number(tier.unitPrice)}
                  inline
                  className="text-[14px]!"
                />
              </td>
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
};

export default BulkPricing;
