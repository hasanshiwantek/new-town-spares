"use client";

import PriceSummary, { SaleBadge } from "../productprice/PriceSummary";
import { useAppDispatch, useAppSelector } from "@/hooks/useReduxHooks";
import { useAllowPurchasing } from "@/hooks/useAllowPurchasing";
import { clampQty, getQtyError } from "@/lib/utils";
import { addCart, fetchCartList } from "@/redux/slices/cartsSlice";
import { RootState } from "@/redux/store";
import { REGEX } from "@/regex/regex";
import { showCartError } from "@/utils/cartError";
import { errorMessage, successMessage } from "@/utils/message";
import useContactInfo from "@/hooks/useContactInfo";
import { getProductInfo } from "@/utils/product";
import type { ProductStock } from "@/utils/stock";
import Image from "next/image";
import Link from "next/link";
import { useState } from "react";
import BulkInquiryModal from "../modal/BulkInquiryModal";
import CompareCheckbox from "../compare/CompareCheckbox";
import ListingStockText from "./ListingStockText";
interface Product extends ProductStock {
  id: number;
  name: string;
  slug: string;
  productUrl?: string;
  sku: string;
  price: any;
  msrp: any;
  rating: any;
  reviews: any;
  brand?: { id: number; name: string };
  categories?: { id: number; name: string }[];
  image?: { path?: string }[];
  description?: string;
  customFields?: Record<string, string>;
  purchasabilityStatus: string;
  minPurchaseQuantity?: number;
  maxPurchaseQuantity?: number;
  callForPricingPhone?: string;
  allowPurchase?: boolean;
}

export default function ProductCategoryCard({ product }: { product: Product }) {
  const [isModalOpen, setIsModalOpen] = useState(false);
  const dispatch = useAppDispatch();
  const cart = useAppSelector((state: RootState) => state.carts?.items);
  const { allowed: canPurchase } = useAllowPurchasing();
  const info = getProductInfo(product);
  const {
    id,
    productName,
    sku,
    productUrl,
    hasBrand,
    brandName,
    imageSrc,
    imageAlt,
    isOnSale,
    isPreOrder,
    hasOptions,
    callForPricingLabel,
    callForPricingTel,
    availableForSale,
    disabledAddToCart,
    minQty,
    maxQty,
  } = info;
  const contactInfo = useContactInfo();
  const [quantity, setQuantity] = useState<number | string>(minQty);

  const handleQuantityChange = (e: React.ChangeEvent<HTMLInputElement>) => {
    const val = e.target.value;
    if (val === "" || REGEX.DIGITS_ONLY.test(val)) {
      setQuantity(val === "" ? "" : Number(val));
    }
  };


  return (
    <div className="bg-white shadow-[0_0_1px_0_rgba(51,51,51,0.5)] grid gap-4 items-start w-full transition-all duration-300 grid-cols-1 sm:grid-cols-[150px_minmax(0,1fr)_180px] p-[21px]">
      {/* Product Image (Left) */}
      <div className="flex items-center justify-center shrink-0 mx-auto w-full max-w-[150px] aspect-square">
        <Link
          href={productUrl}
          className="relative flex items-center justify-center w-full h-full"
        >
          <Image
            src={imageSrc}
            alt={imageAlt}
            width={150}
            height={150}
            className="object-contain w-full h-full"
          />
          {isOnSale && availableForSale && (
            <SaleBadge className="absolute left-0 top-0" />
          )}
        </Link>
      </div>

      {/* Product Details (Center) */}
      <div className="flex flex-col justify-center gap-1 text-left w-full min-w-0 sm:mt-6">
        <div className="flex flex-wrap items-baseline gap-1">
          {hasBrand && (
            <span className="font-bold text-text-secondary text-[14px]">
              {brandName}
            </span>
          )}
          <span className="text-text-secondary text-[13px]">
            SKU: {sku || "—"}
          </span>
        </div>
        <Link
          href={productUrl}
          className="cursor-pointer group mt-1"
        >
          <p className="text-text-secondary text-[15px] leading-snug line-clamp-3 group-hover:text-brand-primary transition-colors">
            {productName}
          </p>
        </Link>
        <CompareCheckbox
          productId={id}
          productName={productName}
          className="mt-2"
        />
      </div>

      {/* Pricing & CTA (Right) */}
      <div className="flex flex-col items-center sm:items-end justify-center gap-2 w-full shrink-0">
        <div className="flex flex-col items-start w-full max-w-[200px]">
          {availableForSale ? (
            <PriceSummary info={info} />
          ) : (
            // Call-for-price products: no prices, the CTA takes their place.
            <Link
              href={callForPricingTel ?? contactInfo.phone.href}
              className=" py-[6px] px-[20px] bg-brand-orange hover:bg-brand-orange-deep text-white font-light text-[18px] tracking-wide transition-colors"
            >
              {callForPricingLabel}
            </Link>
          )}
          <div className="w-full border-t border-gray-200 my-2" />
          <ListingStockText
            product={product}
            className="text-text-secondary text-[14px] w-full text-left mb-2"
          />
          {availableForSale && canPurchase && hasOptions && (
            <Link
              href={productUrl}
              className="font-button mb-[11px] flex h-[44px] w-full items-center justify-center bg-confirmation text-[14px] font-light text-text-on-brand transition-colors hover:bg-confirmation-hover-light"
            >
              Choose options
            </Link>
          )}
          {availableForSale && canPurchase && !hasOptions && (
            <div className="w-full flex items-center">
              <input
                aria-label={`Quantity of ${productName}`}
                type="number"
                value={quantity}
                min={minQty}
                onChange={handleQuantityChange}
                className="w-[44px] h-[44px] border border-line bg-white text-center text-[14px] text-text-secondary focus:outline-none focus:border-confirmation [appearance:textfield] [&::-webkit-outer-spin-button]:appearance-none [&::-webkit-inner-spin-button]:appearance-none"
              />
              <button
                onClick={() => {
                  if (availableForSale) {
                    const qtyError = getQtyError(quantity, product);
                    if (qtyError) {
                      errorMessage(qtyError);
                      setQuantity(clampQty(quantity, product));
                      return;
                    }
                    const cartItem = cart.find(
                      (item: any) => item.id === id,
                    );
                    const currentQty = cartItem?.quantity || 0;
                    const remaining =
                      maxQty !== undefined ? maxQty - currentQty : Infinity;
                    if (remaining <= 0) {
                      errorMessage(
                        `You have already reached the maximum limit (${maxQty}) for this product.`,
                      );
                      return;
                    }

                    if (Number(quantity) > remaining) {
                      errorMessage(
                        `You can add only ${remaining} more of this product (maximum ${maxQty}).`,
                      );
                      return;
                    }

                    dispatch(
                      addCart({
                        data: {
                          productId: id,
                          quantity: clampQty(quantity, product),
                        },
                      }),
                    )
                      .unwrap()
                      .then(() => {
                        successMessage(`${productName} added to cart!`);
                        dispatch(fetchCartList());
                        // router.push("/cart");
                      })
                      .catch((err) =>
                        showCartError(err, "Failed to add to cart"),
                      );
                  }
                }}
                disabled={disabledAddToCart}
                className="font-button flex-1 h-[44px] bg-confirmation text-text-on-brand text-[14px] font-light transition-colors hover:bg-confirmation-hover-light disabled:opacity-50 disabled:cursor-not-allowed! disabled:hover:bg-confirmation"
              >
                {isPreOrder ? "Pre-Order Now" : "Add to Cart"}
              </button>
            </div>
          )}
        </div>
      </div>

      <BulkInquiryModal
        isOpen={isModalOpen}
        onClose={() => setIsModalOpen(false)}
        product={{ name: productName, image: imageSrc, sku }}
      />
    </div>
  );
}
