"use client";

import { useAllowPurchasing } from "@/hooks/useAllowPurchasing";
import { useAppDispatch } from "@/hooks/useReduxHooks";
import axiosInstance from "@/lib/axiosInstance";
import { compareUrl, readCompareIds } from "@/lib/compareUrl";
import { addCart, fetchCartList } from "@/redux/slices/cartsSlice";
import { removeCompare } from "@/redux/slices/compareSlice";
import { showCartError } from "@/utils/cartError";
import { successMessage } from "@/utils/message";
import { getProductInfo, type ProductInfoSource } from "@/utils/product";
import { decode } from "html-entities";
import { X } from "lucide-react";
import Image from "next/image";
import Link from "next/link";
import { useRouter, useSearchParams } from "next/navigation";
import { useEffect, useState, type ReactNode } from "react";
import { Stars } from "../Product/ProductReviews";
import ProductPrice from "../productprice/ProductPrice";

type CompareProduct = ProductInfoSource & {
  id: number;
  hasOptions?: boolean;
  summary?: string | null;
  averageRating?: number | string | null;
  reviewCount?: number | null;
  customFields?: Record<string, string> | null;
};

type Result = {
  key: string; // the ids this answers
  products: CompareProduct[];
  showRating: boolean;
  error: string | null;
};

const CELL = "border border-line p-4 align-top text-left font-normal";
const ACTION =
  "inline-flex h-[42px] w-full items-center justify-center bg-confirmation px-4 text-[14px] text-white transition-colors hover:bg-confirmation-hover-light disabled:opacity-50 disabled:cursor-not-allowed!";

export default function CompareProducts() {
  const dispatch = useAppDispatch();
  const router = useRouter();
  const { allowed: canPurchase } = useAllowPurchasing();
  const ids = readCompareIds(useSearchParams().get("ids"));
  const key = ids.join(",");
  const [result, setResult] = useState<Result | null>(null);
  const [addingId, setAddingId] = useState<number | null>(null);

  useEffect(() => {
    if (!key) return;
    // An answer for a list that has since changed must not show
    let cancelled = false;
    axiosInstance
      .get("web/products/compare", { params: { ids: key } })
      .then((res) => {
        if (cancelled) return;
        const data = res.data?.data;
        setResult({
          key,
          products: data?.products ?? [],
          showRating: !!data?.showRating,
          error: null,
        });
      })
      .catch((err) => {
        if (cancelled) return;
        setResult({
          key,
          products: [],
          showRating: false,
          error:
            err.response?.data?.message ||
            "Failed to load the comparison. Please try again.",
        });
      });
    return () => {
      cancelled = true;
    };
  }, [key]);

  // While a shorter list loads, keep showing the products still in it
  const products = (result?.products ?? []).filter((p) => ids.includes(p.id));
  const loading = !!key && result?.key !== key && !products.length;

  const remove = (id: number) => {
    dispatch(removeCompare(id));
    router.replace(compareUrl(ids.filter((other) => other !== id)), {
      scroll: false,
    });
  };

  const addToCart = async (id: number, name: string) => {
    setAddingId(id);
    try {
      await dispatch(addCart({ data: { productId: id, quantity: 1 } })).unwrap();
      successMessage(`${name} added to cart!`);
      dispatch(fetchCartList());
    } catch (err: any) {
      showCartError(err, "Failed to add to cart");
    } finally {
      setAddingId(null);
    }
  };

  const action = (product: CompareProduct) => {
    const { productName, productUrl, price } = getProductInfo(product);
    if (product.hasOptions || !canPurchase || price <= 0) {
      return (
        <Link href={productUrl} className={ACTION}>
          {product.hasOptions && canPurchase ? "Choose Options" : "View Product"}
        </Link>
      );
    }
    return (
      <button
        type="button"
        disabled={addingId !== null}
        onClick={() => addToCart(product.id, productName)}
        className={ACTION}
      >
        {addingId === product.id ? "Adding..." : "Add to Cart"}
      </button>
    );
  };

  // Every custom field any of the products has, in the order they come
  const fieldNames = [
    ...new Set(products.flatMap((p) => Object.keys(p.customFields ?? {}))),
  ];

  const rows: { label: string; cell: (product: CompareProduct) => ReactNode }[] =
    [
      {
        label: "Price",
        cell: (product) => {
          const { price, msrp, hasMsrp, callForPricingTel } =
            getProductInfo(product);
          if (price <= 0)
            return (
              <a href={callForPricingTel} className="underline">
                Call for price
              </a>
            );
          return (
            <>
              {hasMsrp && (
                <span className="block">
                  Price:{" "}
                  <ProductPrice price={msrp} inline className="text-[14px]!" />
                </span>
              )}
              <ProductPrice
                price={price}
                inline
                className="text-confirmation text-[20px]!"
              />
            </>
          );
        },
      },
      { label: "Brand", cell: (product) => product.brand?.name },
      { label: "Availability", cell: (product) => product.availabilityText },
      ...(result?.showRating
        ? [
            {
              label: "Rating",
              cell: (product: CompareProduct) =>
                product.reviewCount ? (
                  <span className="flex flex-wrap items-center gap-2">
                    {/* Whole stars only, so the exact rating is written too */}
                    <Stars
                      rating={Math.round(Number(product.averageRating) || 0)}
                    />
                    {Number(product.averageRating) || 0} ({product.reviewCount})
                  </span>
                ) : (
                  "No reviews"
                ),
            },
          ]
        : []),
      {
        label: "Description",
        cell: (product) => product.summary && decode(product.summary),
      },
      ...fieldNames.map((name) => ({
        label: name,
        cell: (product: CompareProduct) => product.customFields?.[name],
      })),
    ];

  return (
    <div className="mx-auto w-full px-4 py-8 text-[14px] text-text-secondary lg:px-6">
      <h1 className="mb-6 text-[28px] leading-[33.6px]">
        {products.length
          ? `Comparing ${products.length} ${products.length === 1 ? "Product" : "Products"}`
          : "Compare Products"}
      </h1>

      {loading ? (
        <p role="status">Loading comparison...</p>
      ) : !products.length ? (
        <p role={result?.error ? "alert" : undefined}>
          {(key && result?.error) ||
            "No products to compare. Tick Compare on the products you want to see side by side."}
        </p>
      ) : (
        <>
          {products.length === 1 && (
            <p className="mb-4">
              Tick Compare on another product to see them side by side.
            </p>
          )}
          <div
            className="overflow-x-auto"
            role="region"
            aria-label="Product comparison"
            tabIndex={0}
          >
            <table className="w-full table-fixed border-collapse bg-white">
              <colgroup>
                <col className="w-[120px] md:w-[180px]" />
                {products.map((product) => (
                  <col key={product.id} className="w-[220px] md:w-[260px]" />
                ))}
              </colgroup>
              <thead>
                <tr>
                  <td className={CELL} />
                  {products.map((product) => {
                    const { productName, productUrl, imageSrc } =
                      getProductInfo(product);
                    return (
                      <th key={product.id} scope="col" className={CELL}>
                        <button
                          type="button"
                          onClick={() => remove(product.id)}
                          aria-label={`Remove ${productName} from comparison`}
                          className="relative tap-area ml-auto flex p-1"
                        >
                          <X className="h-5 w-5" />
                        </button>
                        <Link href={productUrl} className="block hover:underline">
                          <Image
                            src={imageSrc}
                            alt=""
                            width={180}
                            height={180}
                            className="mx-auto mb-3 aspect-square object-contain"
                          />
                          <span className="text-[15px] break-words">
                            {productName}
                          </span>
                        </Link>
                      </th>
                    );
                  })}
                </tr>
              </thead>
              <tbody>
                {rows.map(({ label, cell }, index) => (
                  <tr key={`${index}-${label}`}>
                    <th scope="row" className={`${CELL} font-bold! break-words`}>
                      {label}
                    </th>
                    {products.map((product) => (
                      <td key={product.id} className={`${CELL} break-words`}>
                        {cell(product) || "—"}
                      </td>
                    ))}
                  </tr>
                ))}
                <tr>
                  <td className={CELL} />
                  {products.map((product) => (
                    <td key={product.id} className={CELL}>
                      {action(product)}
                    </td>
                  ))}
                </tr>
              </tbody>
            </table>
          </div>
        </>
      )}
    </div>
  );
}
