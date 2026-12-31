"use client";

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
import React, { useState } from "react";
import ListingStockText from "../Product/ListingStockText";
import CompareCheckbox from "../compare/CompareCheckbox";
import ProductPrice from "../productprice/ProductPrice";

interface Brand {
  id: number;
  name: string;
  slug?: string;
  logo?: string;
}

interface Product extends ProductStock {
  id: number;
  brand: Brand;
  sku: string;
  name: string;
  price: number | string;
  msrp?: number;
  image?: { path?: string; isPrimary?: number }[];
  slug: string;
  productUrl?: string;
  minPurchaseQuantity: number;
  maxPurchaseQuantity: number;
  purchasabilityStatus: string;
  callForPricingPhone?: string;
  allowPurchase?: boolean;
}

interface ProductCardProps {
  product: Product;
}

const ProductCard: React.FC<ProductCardProps> = ({ product }) => {
  const dispatch = useAppDispatch();
  const cart = useAppSelector((state: RootState) => state.carts?.items);
  const { allowed: canPurchase } = useAllowPurchasing();
  const {
    id,
    productName,
    sku,
    productUrl,
    brandName,
    brandUrl,
    imageSrc,
    price,
    msrp,
    hasMsrp,
    callForPricingTel,
    availableForSale,
    disabledAddToCart,
    minQty,
    maxQty,
  } = getProductInfo(product);
  const contactInfo = useContactInfo();
  const [quantity, setQuantity] = useState<number | string>(minQty);

  const handleQuantityChange = (e: React.ChangeEvent<HTMLInputElement>) => {
    const val = e.target.value;
    if (val === "" || REGEX.DIGITS_ONLY.test(val)) {
      setQuantity(val === "" ? "" : Number(val));
    }
  };

  return (
    <div className="bg-white border transition flex flex-col h-full p-[21px]">
      <Link href={productUrl}>
        <div className="relative w-full aspect-square">
          <Image
            src={imageSrc}
            alt={productName}
            fill
            sizes="(max-width: 550px) calc(100vw - 84px), 340px"
            className="object-contain"
          />
        </div>
      </Link>

      {/* Info Wrapper */}
      <div className="flex flex-col flex-1">
        <p className="text-[14px] leading-[21px] text-text-secondary mb-2">
          <span
            className="font-bold "
          >
            {brandName}
          </span>{" "}
          <span className="text-[13px]">SKU: {sku}</span>
        </p>

        <Link href={productUrl}>
          <p className="text-text-dark-cool text-[15px] leading-[18px] font-normal mb-[7px] line-clamp-4 hover:text-danger">
            {productName}
          </p>
        </Link>

        {/* Bottom block — anchored so price/stock/cart align across cards like live */}
        <div className="mt-auto flex flex-col">
          {/* Price Section */}
          {availableForSale ? (
            <div className="flex flex-col items-start pb-[11px]">
              {hasMsrp ? (
                <>
                  <span className="text-text-secondary text-[14px] leading-[21px]">
                    Price:{" "}
                    <span>
                      <ProductPrice
                        price={msrp}
                        inline={true}
                        className="text-[15px]! text-text-secondary"
                      />
                    </span>
                  </span>
                  <span className="text-[20px] leading-[20px] font-light text-confirmation">
                    <ProductPrice
                      price={price}
                      inline={true}
                      className="text-confirmation text-[20px]!"
                    />
                  </span>
                </>
              ) : (
                <span className="text-[20px] leading-[20px] font-light text-confirmation">
                  <ProductPrice
                    price={price}
                    inline={true}
                    className="text-confirmation text-[20px]!"
                  />
                </span>
              )}
            </div>
          ) : (
            <div className="flex flex-col items-start mb-2">
              <Link
                href={callForPricingTel ?? contactInfo.phone.href}
                className=" py-[6px] px-[20px] bg-brand-orange hover:bg-brand-orange-deep text-white font-light text-[18px] tracking-wide transition-colors"
              >
                CALL FOR PRICE
              </Link>
            </div>
          )}

          {/* Divider */}
          <hr className="border-t border-line" />

          {/* In Stock */}
          <ListingStockText
            product={product}
            className="text-[14px] text-text-secondary pt-[11px] mb-[10px]"
          />
          <CompareCheckbox
            productId={id}
            productName={productName}
            className="mb-[10px]"
          />

          {/* Quantity + Add to Cart Row */}
          {availableForSale && canPurchase && (
            <div className="flex items-center pb-[11px]">
              {/* Quantity Input */}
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
                      })
                      .catch((err) =>
                        showCartError(err, "Failed to add to cart"),
                      );
                  }
                }}
                disabled={disabledAddToCart}
                className="flex-1 h-[44px] bg-confirmation text-white text-[14px] font-light transition-colors hover:bg-confirmation-hover-light disabled:opacity-50 disabled:cursor-not-allowed! disabled:hover:bg-confirmation"
              >
                ADD TO CART
              </button>
            </div>
          )}
        </div>
      </div>
    </div>
  );
};

export default ProductCard;
