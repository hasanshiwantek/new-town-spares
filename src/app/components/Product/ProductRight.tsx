"use client";
import { CONTACT_INFO } from "@/const/contact";
import useContactInfo from "@/hooks/useContactInfo";
import { useAppDispatch, useAppSelector } from "@/hooks/useReduxHooks";
import {
  PURCHASING_DISABLED_MESSAGE,
  useAllowPurchasing,
} from "@/hooks/useAllowPurchasing";
import { useInventorySettings } from "@/hooks/useInventorySettings";
import { clampQty, getQtyError } from "@/lib/utils";
import { addCart, fetchCartList } from "@/redux/slices/cartsSlice";
import { RootState } from "@/redux/store";
import { REGEX } from "@/regex/regex";
import { showCartError } from "@/utils/cartError";
import { errorMessage } from "@/utils/message";
import { getProductInfo, ProductInfoSource } from "@/utils/product";
import { backorderedQuantity, productPageStock } from "@/utils/stock";
import { CircleAlert } from "lucide-react";
import Link from "next/link";
import { useState } from "react";
import AddToCartModal from "../modal/AddToCartModal";
import BulkInquiryModal from "../modal/BulkInquiryModal";
import ProductPrice from "../productprice/ProductPrice";
import {
  FaCcAmex,
  FaCcDiscover,
  FaCcMastercard,
  FaCcStripe,
  FaCcVisa,
} from "react-icons/fa";
interface ProductRightProps {
  product: ProductInfoSource;
  quantity: number | string;
  setQuantity: (value: number | "") => void;
  increment?: () => void;
  decrement?: () => void;
  onAddToCart?: () => void;
}

const ProductRight = ({
  product,
  quantity,
  setQuantity,
}: ProductRightProps) => {
  const [isModalOpen, setIsModalOpen] = useState(false);
  const [isCartModalOpen, setIsCartModalOpen] = useState(false);
  const [isAdding, setIsAdding] = useState(false);
  const cart = useAppSelector((state: RootState) => state.carts?.items);
  const dispatch = useAppDispatch();
  const { allowed: canPurchase } = useAllowPurchasing();
  const {
    id,
    productName,
    sku,
    imageSrc,
    hasBrand,
    brandName,
    price,
    callForPricingTel,
    availableForSale,
    isOutOfStock,
    disabledAddToCart,
    minQty,
    maxQty,
  } = getProductInfo(product);
  const contactInfo = useContactInfo();
  const settings = useInventorySettings();
  const stock = productPageStock(product, settings);
  // As the quantity changes: what would be backordered, or why it can't be bought
  const backordered = backorderedQuantity(product, quantity);
  const backorderedText =
    backordered > 0 && settings?.showQuantityOnBackorder
      ? `${backordered} will be backordered`
      : null;
  const backorderMessage =
    backordered > 0 && settings?.showBackorderMessage
      ? product?.backorderMessage?.trim() || null
      : null;
  const quantityError =
    !isOutOfStock &&
    maxQty !== undefined &&
    (minQty > maxQty || Number(quantity) > maxQty)
      ? getQtyError(quantity, product)
      : null;

  return (
    <>
      <aside className="product-right w-full mt-3 [grid-area:buy]">
        {/* Top: Price, Stock, Quantity, Add to Cart */}
        {availableForSale ? (
          <div className="border border-line w-full p-7 ">
            <div className="text-[20px] font-semibold text-confirmation mb-[16px]">
              {price > 0 && (
                <ProductPrice
                  price={price}
                  inline
                  className="text-confirmation !text-[20px] !font-normal"
                />
              )}
            </div>
            {(stock.status || stock.level !== null || stock.prompt) && (
              <div className="text-text-secondary text-[14px] mt-[8px] font-light">
                {stock.status && <p>{stock.status}</p>}
                {(stock.level !== null || stock.prompt) && (
                  <p>
                    {stock.level !== null && (
                      <span className="font-semibold">
                        {stock.level} in stock
                      </span>
                    )}
                    {stock.level !== null && stock.prompt && " | "}
                    {stock.prompt}
                  </p>
                )}
              </div>
            )}

            {/* Follows the quantity typed below */}
            <div
              aria-live="polite"
              className="text-text-secondary text-[14px] font-light"
            >
              {(backorderedText || backorderMessage) && (
                <p>
                  {backorderedText && (
                    <span className="font-semibold">{backorderedText}</span>
                  )}
                  {backorderedText && backorderMessage && " | "}
                  {backorderMessage}
                </p>
              )}
            </div>

            {!canPurchase && (
              <p className="mt-4 text-text-secondary text-[14px] font-light">
                {PURCHASING_DISABLED_MESSAGE}.
              </p>
            )}
            {canPurchase && (
            <div className="mt-4 flex flex-col gap-2 items-start">
              <label className="text-text-secondary text-[13px] mb-1 font-light">
                Quantity:
              </label>
              <input
                type="number"
                min={minQty}
                max={maxQty || undefined}
                value={quantity}
                onChange={(e) => {
                  const val = e.target.value;
                  if (val === "" || REGEX.DIGITS_ONLY.test(val)) {
                    setQuantity(val === "" ? "" : Number(val));
                  }
                }}
                className="font-bold! w-[50px] h-[44px] text-center text-[14px] border border-line rounded bg-white text-black focus:outline-none [appearance:textfield] [&::-webkit-outer-spin-button]:appearance-none [&::-webkit-inner-spin-button]:appearance-none"
                aria-label="Quantity"
                inputMode="numeric"
                pattern="[0-9]*"
              />
              <div aria-live="polite" className="w-full">
                {quantityError && (
                  <p className="mt-2 flex items-center gap-3 rounded-[4px] bg-danger-tint px-4 py-3 text-[13px] leading-[19.5px] text-text-secondary">
                    <CircleAlert
                      size={20}
                      aria-hidden="true"
                      className="shrink-0 fill-danger-muted text-text-on-brand"
                    />
                    {quantityError}
                  </p>
                )}
              </div>
            </div>
            )}
            {availableForSale && canPurchase && (
              <button
                aria-label={`Add ${quantity} ${productName} to cart`}
                onClick={() => {
                  const qtyError = getQtyError(quantity, product);
                  if (qtyError) {
                    errorMessage(qtyError);
                    setQuantity(clampQty(quantity, product));
                    return;
                  }
                  const existingItem = cart.find((item: any) => item.id === id);
                  const currentQty = existingItem ? existingItem.quantity : 0;
                  const desiredQty = clampQty(quantity, product);
                  const remainingQty =
                    maxQty !== undefined ? maxQty - currentQty : desiredQty;

                  if (remainingQty <= 0) {
                    errorMessage(
                      `Cannot add more than ${maxQty} ${maxQty === 1 ? "unit" : "units"} of ${productName} to cart.`,
                    );
                    return;
                  }

                  if (desiredQty > remainingQty) {
                    errorMessage(
                      `You can add only ${remainingQty} more of ${productName} (maximum ${maxQty}).`,
                    );
                    return;
                  }
                  const quantityToAdd = desiredQty;
                  setIsCartModalOpen(true);
                  setIsAdding(true);
                  dispatch(
                    addCart({
                      data: {
                        productId: id,
                        quantity: quantityToAdd,
                      },
                    }),
                  )
                    .unwrap()
                    .then(() => dispatch(fetchCartList()))
                    .catch((err) => {
                      setIsCartModalOpen(false);
                      showCartError(err, "Failed to add to cart");
                    })
                    .finally(() => setIsAdding(false));
                }}
                disabled={disabledAddToCart || isAdding || !!quantityError}
                className="w-full min-h-[44px] mt-8 py-3 bg-brand-orange hover:bg-brand-brown text-white text-[14px] transition-colors font-light! disabled:opacity-50 disabled:cursor-not-allowed! disabled:hover:bg-brand-orange"
              >
                ADD TO CART
              </button>
            )}
          </div>
        ) : (
          <div className="border border-gray-300 rounded-lg w-full p-7 ">
            <Link
              href={callForPricingTel ?? contactInfo.phone.href}
              className="w-full block text-center py-3 bg-brand-orange hover:bg-brand-orange-deep text-white font-semibold text-[15px] transition-colors"
            >
              CALL FOR PRICE
            </Link>

            <p className="mt-8">
              We're committed to offering you unbeatable prices and delivering
              exceptional service. Feel free to get in touch with us anytime –
              we're here and eager to assist you !
            </p>
          </div>
        )}

        {/* Expert Team Support */}
        <div className="border border-line w-full mt-6 p-7 hidden min-[801px]:block">
          <p className="text-center text-text-gray-light text-[15px] leading-[22.5px] font-normal uppercase tracking-wide">
            Expert Team Support
          </p>
          <div className="w-full flex gap-2 justify-between items-center flex-nowrap mt-4">
            <a
              href="mailto:support@newtownspares.com"
              className="relative tap-area px-[6px] py-[5px] bg-surface-charcoal text-white text-[12.6px] leading-[18.9px] font-medium shadow-sm transition-colors w-full text-center"
            >
              Email
            </a>
            <a
              href={`https://wa.me/${CONTACT_INFO.phone.number}`}
              target="_blank"
              rel="noopener noreferrer"
              className="relative tap-area px-[6px] py-[5px] bg-surface-charcoal text-white text-[12.6px] leading-[18.9px] font-medium shadow-sm transition-colors w-full text-center"
            >
              WhatsApp
            </a>
            <a
              href=""
              target="_blank"
              rel="noopener noreferrer"
              className="relative tap-area px-[6px] py-[5px] bg-surface-charcoal text-white text-[12.6px] leading-[18.9px] font-medium shadow-sm transition-colors w-full text-center"
            >
              Teams
            </a>
          </div>
          <p className="text-center text-text-secondary! text-[14px]! mt-4">
            <a href={contactInfo.phone.href}>{contactInfo.phone.display}</a>
          </p>
          <button
            type="button"
            onClick={() => setIsModalOpen(true)}
            className="w-full min-h-[44px] mt-4 py-3 bg-white border border-text-secondary text-text-secondary font-normal text-[14px] hover:bg-text-secondary hover:text-white transition-colors"
          >
            Request A Bulk Quote
          </button>
          <div className="flex items-center gap-3 mt-4 text-black text-5xl">
            <FaCcVisa />
            <FaCcMastercard />
            <FaCcAmex />
            <FaCcDiscover />
            <FaCcStripe />
          </div>
        </div>
      </aside>

      <BulkInquiryModal
        isOpen={isModalOpen}
        onClose={() => setIsModalOpen(false)}
        product={{ name: productName, image: imageSrc, sku }}
      />

      <AddToCartModal
        isOpen={isCartModalOpen}
        onClose={() => setIsCartModalOpen(false)}
        loading={isAdding}
        product={{
          id,
          name: productName,
          image: imageSrc,
          brand: hasBrand ? brandName : undefined,
          price,
        }}
      />
    </>
  );
};

export default ProductRight;
