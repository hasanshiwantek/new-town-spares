"use client";
import LineDetails from "@/app/components/Cart/LineDetails";
import TotalSpinner from "@/app/components/Cart/TotalSpinner";
import { useAddProductBySku } from "@/hooks/useAddProductBySku";
import { useAllowPurchasing } from "@/hooks/useAllowPurchasing";
import { useCartQuote } from "@/hooks/useCartQuote";
import { useOrderTotals } from "@/hooks/useFormatPrice";
import { useAppDispatch, useAppSelector } from "@/hooks/useReduxHooks";
import { fetchCategories } from "@/lib/api/category";
import { formatExact } from "@/lib/money";
import { resolveCartQty } from "@/lib/utils";
import { customerLogout, logout } from "@/redux/slices/authSlice";
import {
  addBySku,
  deleteCart,
  fetchCartList,
  updateCart,
} from "@/redux/slices/cartsSlice";
import { RootState } from "@/redux/store";
import { pathHref } from "@/utils/href";
import { showCartError } from "@/utils/cartError";
import { errorMessage, successMessage } from "@/utils/message";
import useContactInfo from "@/hooks/useContactInfo";
import { getProductInfo } from "@/utils/product";
import { removeFromStorage } from "@/utils/storage";
import { ChevronRight, Menu, X } from "lucide-react";
import Image from "next/image";
import Link from "next/link";
import { useRouter } from "next/navigation";
import React, { useEffect, useRef, useState } from "react";
import {
  FaChevronDown,
  FaHeadphones,
  FaShoppingCart,
  FaUser,
} from "react-icons/fa";
import usaFlag from "../../../../public/usa-logo.png";
import CartLoadingOverlay from "../Cart/CartLoadingOverlay";
import StockPositionLines from "../Cart/StockPositionLines";
import ConfirmationModal from "../modal/confirmationModal";
import ProductPrice from "../productprice/ProductPrice";
import GlobalSearchBar from "./GlobalSearchBar";
import MobileSearchBar from "./MobileSearchBar";
import StoreCreditBalance from "./StoreCreditBalance";
import StoreLogo from "./StoreLogo";
const Navbar: React.FC = () => {
  const [currencyOpen, setCurrencyOpen] = useState(false);
  const [mobileOpen, setMobileOpen] = useState(false);
  const [burgerMenuOpen, setBurgerMenuOpen] = useState(false);

  const cart = useAppSelector((state: RootState) => state.carts.items);
  const contactInfo = useContactInfo();
  const totalCartItems = cart.reduce(
    (sum: number, item: any) => sum + (item?.quantity || 0),
    0,
  );
  // The cart priced by the backend (saved shipping and coupon included), the
  // same totals as the cart page; until it arrives, the frontend's subtotal
  const { display: localTotals } = useOrderTotals({ cart, shippingRates: [] });
  const { totals: quoteTotals, loading: quoteLoading } = useCartQuote();
  const cartTotals = quoteTotals ?? localTotals;
  const auth = useAppSelector((state: RootState) => state?.auth);
  const currencyRef = useRef<HTMLDivElement | null>(null);
  const dispatch = useAppDispatch();
  const { currencies, selectedCurrency } = useAppSelector(
    (state: RootState) => state.currency,
  );
  const { loading, cartLoading } = useAppSelector(
    (state: RootState) => state.carts,
  );
  const [categories, setCategories] = useState<any[]>([]);

  const [open, setOpen] = useState(false);
  const [isAccountOpen, setIsAccountOpen] = useState(false);
  const [isCartOpen, setIsCartOpen] = useState(false);
  const cartRef = useRef<HTMLDivElement | null>(null);
  const accountRef = useRef<HTMLDivElement | null>(null);
  const [showLogoutModal, setShowLogoutModal] = useState(false);
  const handleConfirmLogout = async () => {
    try {
      await dispatch(customerLogout()).unwrap();
      dispatch(logout());
      setShowLogoutModal(false);
      router.replace("/auth/login");
    } catch (error) {
      errorMessage(typeof error === "string" ? error : "Logout failed");
    }
  };

  const [quantities, setQuantities] = useState<{
    [key: string]: number | string;
  }>({});
  const [updatingQty, setUpdatingQty] = useState<string | null>(null);
  const { skuInput, setSkuInput, qty, setQty, adding, handleAddBySku } =
    useAddProductBySku();
  const [validationMessage, setValidationMessage] = useState("");
  const handleChange = (id: string, value: string) => {
    if (value === "" || /^\d*$/.test(value)) {
      setQuantities((prev) => ({
        ...prev,
        [id]: value,
      }));
    }
  };
  const handleSkuCart = async () => {
    if (skuInput == "" || Number(qty) < 1) {
      setValidationMessage("Please complete the SKU and quantity fields");
      setTimeout(() => {
        setValidationMessage("");
      }, 2000);
      return;
    }
    setValidationMessage("");
    const result = await dispatch(
      addBySku({ sku: skuInput, quantity: Number(qty) }),
    );
    if (addBySku.fulfilled.match(result)) {
      // The API sends no message on success, so the toast was empty
      successMessage(
        result.payload?.message ||
          `Added ${Number(qty)} × ${skuInput.trim()} to your cart.`,
      );
      setSkuInput("");
      setQty(1);
      dispatch(fetchCartList());
    } else {
      //  errorMessage(result.payload.message);
    }
  };
  useEffect(() => {
    const updated: { [key: string]: number } = {};
    cart.forEach((item: any) => {
      updated[item.cartItemId] = item.quantity;
    });
    setQuantities(updated);
  }, [cart]);

  const handleQtyCommit = (item: any) => {
    const id = item.cartItemId;
    const { quantity: newQty, error } = resolveCartQty(
      quantities[id] ?? item.quantity,
      item,
    );
    if (error) errorMessage(error);

    if (newQty === Number(item.quantity)) {
      setQuantities((prev) => ({ ...prev, [id]: item.quantity }));
      return;
    }

    setQuantities((prev) => ({ ...prev, [id]: newQty }));
    setUpdatingQty(id);
    dispatch(
      updateCart({
        id,
        data: {
          quantity: newQty,
        },
      }),
    )
      .unwrap()
      .then(() => {
        removeLocalShipping();
        return dispatch(fetchCartList());
      })
      .catch((err) => {
        showCartError(err, "Failed to update cart");
        setQuantities((prev) => ({ ...prev, [id]: item.quantity }));
      })
      .finally(() => {
        setUpdatingQty(null);
      });
  };

  const handleQtyKeyDown = (e: React.KeyboardEvent<HTMLInputElement>) => {
    if (e.key === "Enter") {
      e.preventDefault();
      e.currentTarget.blur();
    }
  };

  // Shared qty <input> so mobile + desktop stay identical in behaviour.
  const qtyInput = (item: any) => (
    <div className="w-[44px] h-[44px] border border-line overflow-hidden bg-white shrink-0">
      <input
        aria-label={`Quantity of ${item.name || "item"}`}
        type="number"
        min={getProductInfo(item).minQty}
        value={
          quantities[item.cartItemId] === undefined
            ? item.quantity
            : quantities[item.cartItemId]
        }
        onChange={(e) => handleChange(item.cartItemId, e.target.value)}
        onKeyDown={handleQtyKeyDown}
        onBlur={() => handleQtyCommit(item)}
        className="w-full h-full text-center py-2 outline-none text-[10px]! font-bold! text-text-secondary [appearance:textfield] [&::-webkit-outer-spin-button]:appearance-none [&::-webkit-inner-spin-button]:appearance-none"
      />
    </div>
  );

  const router = useRouter();
  const { allowed: canPurchase } = useAllowPurchasing();
  const handleLogout = () => {
    setShowLogoutModal(true);
  };
  function removeLocalShipping() {
    removeFromStorage("shippingCost");
    removeFromStorage("shippingData");
  }

  const confirmDelete = (item: any) => {
    setUpdatingQty(item.cartItemId);

    dispatch(deleteCart({ id: item.cartItemId }))
      .unwrap()
      .then(() => {
        dispatch(fetchCartList()).then(() => {
          removeLocalShipping();
          setUpdatingQty(null);
        });
      })
      .catch(() => {
        setUpdatingQty(null);
      });
  };
  useEffect(() => {
    if (!auth?.isAuthenticated || !isAccountOpen) return;

    const handleAccountOutside = (event: MouseEvent) => {
      if (
        accountRef.current &&
        !accountRef.current.contains(event.target as Node)
      ) {
        setIsAccountOpen(false);
      }
    };

    document.addEventListener("mousedown", handleAccountOutside);

    return () => {
      document.removeEventListener("mousedown", handleAccountOutside);
    };
  }, [auth?.isAuthenticated, isAccountOpen]);
  // Close menu on outside click
  useEffect(() => {
    const handleClickOutside = (event: MouseEvent) => {
      if (
        currencyRef.current &&
        !currencyRef.current.contains(event.target as Node)
      ) {
        setOpen(false);
      }
      if (cartRef.current && !cartRef.current.contains(event.target as Node)) {
        setIsCartOpen(false);
      }
    };
    document.addEventListener("mousedown", handleClickOutside);
    return () => {
      document.removeEventListener("mousedown", handleClickOutside);
    };
  }, []);
  useEffect(() => {
    fetchCategories().then((data) => setCategories(data));
  }, []);
  useEffect(() => {
    if (burgerMenuOpen) {
      document.body.style.overflow = "hidden";
    } else {
      document.body.style.overflow = "";
    }
    return () => {
      document.body.style.overflow = "";
    };
  }, [burgerMenuOpen]);
  return (
    <div className="bg-card-bg text-text-on-brand z-50 border-b-2 border-brand-primary">
      <nav className="relative w-full max-w-[1684px] mx-auto">
        <div
          className="
        flex items-center justify-between
        gap-3 sm:gap-4 md:gap-6 lg:gap-5 xl:gap-5
        h-[106px] lg:h-[90px] xl:h-[122.98px]
        w-full mx-auto px-7 xl:px-28 py-[10px] xl:py-[21px]
      "
        >
          {/* Left: Hamburger + Logo */}
          <div className="flex items-center gap-3 shrink-0">
            {/* Hamburger Button (Only below lg) */}
            <button
              aria-label="burger-menu"
              onClick={() => setBurgerMenuOpen(!burgerMenuOpen)}
              className="lg:hidden flex items-center justify-center w-[44px] h-[44px] -mx-[7px]"
            >
              {burgerMenuOpen ? (
                <X className="w-10 h-10 text-black" />
              ) : (
                <Menu className="w-10 h-10 text-black" />
              )}
            </button>

            <StoreLogo onClick={() => setBurgerMenuOpen(false)} />
          </div>

          {/* Center: Search (inline, xl+ only) */}
          <div className="hidden xl:flex flex-1 justify-end items-center gap-1 xl:gap-7">
            <div className="relative w-[calc(50vw_-_307px)] max-w-[490px]">
              <GlobalSearchBar />
            </div>

            {canPurchase && (
              <div className="relative flex items-center justify-end xl:max-w-[300px]">
                <input
                  aria-label="Add SKU to Cart"
                  type="text"
                  value={skuInput}
                  onChange={(e) => {
                    setSkuInput(e.target.value);
                    setValidationMessage("");
                  }}
                  placeholder="Add SKU to Cart"
                  className="w-[42%] xl:w-[50%] h-[42px] border px-2 border-border-muted outline-none text-black rounded-l-sm text-[14px]!"
                />

                <div className="w-[30px] xl:w-[48px] h-[42px] text-black flex items-center justify-center border-y border-r border-gray-300">
                  <input
                    aria-label="SKU quantity"
                    type="number"
                    min={1}
                    value={qty}
                    onChange={(e) => {
                      setQty(e.target.value);
                      setValidationMessage("");
                    }}
                    className="w-full h-full text-center text-[14px]! bg-transparent outline-none [appearance:textfield] [&::-webkit-outer-spin-button]:appearance-none [&::-webkit-inner-spin-button]:appearance-none"
                  />
                </div>

                <button
                  type="button"
                  onClick={handleSkuCart}
                  disabled={loading}
                  className="w-[30%] xl:w-[34%] h-[42px] bg-confirmation text-[14px] text-white disabled:opacity-70 rounded-r-sm"
                >
                  {loading ? "loading" : "Add to Cart"}
                </button>
                {validationMessage && (
                  <div className="absolute left-0 top-full mt-1 z-50 w-[360px]  h-14 rounded-none bg-surface-charcoal-alt px-3 py-4 text-white text-[14px] leading-tight">
                    {validationMessage}
                  </div>
                )}
              </div>
            )}
          </div>

          {/* Right Section (Desktop only) */}
          <section className="hidden lg:flex items-center gap-4">
            {/* Currency */}
            {/* <div className="relative" ref={currencyRef}>
              <button
                onClick={() => setOpen(!open)}
                className="flex items-center gap-1 text-xs sm:text-sm md:text-base lg:text-lg font-semibold hover:text-blue-300"
              >
                {selectedCurrency}
                <FaChevronDown className="text-xs" />
              </button>
              {open && (
                <div className="absolute right-0 mt-2 bg-white shadow-lg rounded-md z-50 min-w-[120px]">
                  {currencies?.map((c) => (
                    <div
                      key={c?.code}
                      onClick={() => {
                        dispatch(setSelectedCurrency(c?.code));
                        setOpen(false);
                      }}
                      className="px-4 py-2 hover:bg-gray-100 cursor-pointer text-black text-sm"
                    >
                      {c?.code} - {c?.rate?.toFixed(2)}
                    </div>
                  ))}
                </div>
              )}
            </div> */}

            {/* Account */}
            <div className="relative " ref={accountRef}>
              <div
                onClick={() =>
                  auth?.isAuthenticated
                    ? setIsAccountOpen(!isAccountOpen)
                    : router.push("/auth/login")
                }
                className="flex items-center gap-2 cursor-pointer"
              >
                <div className="w-7 h-7 flex items-center justify-center hover:text-confirmation!">
                  <FaUser className="text-black w-full h-full" />
                </div>
                <span className="hidden min-[1441px]:flex items-center gap-1 text-[16px] text-text-secondary">
                  Account
                  {auth?.isAuthenticated && (
                    <FaChevronDown className="w-3 h-3" />
                  )}
                </span>
              </div>

              {auth?.isAuthenticated && (
                <div
                  className={`absolute right-0 mt-5 w-max bg-white shadow-lg rounded-md border z-50 transition-all duration-200 ${
                    isAccountOpen
                      ? "opacity-100 visible"
                      : "opacity-0 invisible"
                  }`}
                >
                  <ul className="flex flex-col gap-3 px-6 py-4 text-[14px] text-gray-700 font-normal *:underline *:decoration-current *:hover:text-confirmation cursor-pointer">
                    <li>
                      <Link href="/my-account/orders">Orders</Link>
                    </li>
                    <li>
                      <Link href="/my-account/returns">Returns</Link>
                    </li>
                    <li>
                      <Link href="/my-account/messages">Messages</Link>
                    </li>
                    <li>
                      <Link href="/my-account/addresses">Addresses</Link>
                    </li>
                    <li>
                      <Link href="/my-account/recently-viewed">
                        Recently Viewed
                      </Link>
                    </li>
                    <li>
                      <Link href="/my-account/account-settings">
                        Account Settings
                      </Link>
                    </li>
                    <li onClick={handleLogout}>
                      {auth?.loading ? "Signing out..." : "Sign out"}
                    </li>
                  </ul>
                </div>
              )}
            </div>

            {/* Cart  desktop*/}
            <div className="relative flex items-center gap-3" ref={cartRef}>
              <button
                type="button"
                onClick={() => setIsCartOpen((s) => !s)}
                className="relative tap-area flex items-center gap-3"
                aria-label="Open cart"
              >
                <div className="w-10 h-10 flex items-center justify-center rounded">
                  <FaShoppingCart className="text-black w-7 h-6" />
                </div>

                <span className="w-10 h-10 bg-line text-black text-xl flex items-center justify-center rounded-full">
                  {totalCartItems || 0}
                </span>
              </button>

              {isCartOpen && (
                <div className="absolute right-0 top-[110%] mt-4 w-[330px] bg-white border border-gray-200 shadow-xl z-120">
                  <div className="absolute -top-7 right-1 z-120">
                    <ChevronRight className="w-8 h-8 -rotate-90 text-black opacity-20 drop-shadow-md" />
                  </div>
                  <div>
                    <div className="px-5 py-4 border-b border-gray-200">
                      <h2 className="text-text-secondary text-3xl">Your Cart</h2>
                    </div>
                    {cart.length === 0 && (
                      <div className="px-5 py-4 border-b border-gray-200">
                        <p className="text-text-placeholder text-[14px] text-center">
                          Your Cart Is Empty.
                        </p>
                      </div>
                    )}

                    {cart.length > 0 && (
                      <div className="relative max-h-[420px] overflow-y-auto overflow-x-hidden">
                        {cart.map((item) => {
                          const { productName, sku, imageSrc, imageAlt, price } =
                            getProductInfo(item);

                          return (
                            <div
                              key={item.id}
                              className="px-3 py-4 border-gray-200 flex gap-3 min-w-0 w-full"
                            >
                              <div className="shrink-0">
                                <Image
                                  src={imageSrc}
                                  alt={imageAlt}
                                  width={56}
                                  height={56}
                                  className="object-contain w-18 h-18"
                                />
                              </div>

                              <div className="flex-1 min-w-0">
                                <p className="text-text-secondary text-[14px] leading-snug line-clamp-2 break-words">
                                  {productName}
                                </p>

                                <p className="text-text-secondary text-[14px] mt-1 truncate">
                                  {sku}
                                </p>
                                <LineDetails item={item} />
                                <StockPositionLines
                                  stockPosition={item.stockPosition}
                                  quantity={item.quantity}
                                />

                                <div className="mt-2 flex items-center gap-2 min-w-0 w-full">
                                  <div className="w-[44px] h-[44px] border border-gray-300 overflow-hidden bg-white shrink-0">
                                    {qtyInput(item)}
                                  </div>

                                  <span className="text-text-secondary shrink-0">
                                    ×
                                  </span>

                                  <span className="text-brand-primary text-[14px] min-w-0 flex-1 truncate">
                                    <ProductPrice price={price} inline={true} />
                                  </span>

                                  <button
                                    type="button"
                                    onClick={() => confirmDelete(item)}
                                    className="relative tap-area shrink-0 w-6 h-6 rounded-full bg-brand-primary text-white flex items-center justify-center"
                                    aria-label="Remove item"
                                  >
                                    <X size={14} strokeWidth={3} />
                                  </button>
                                </div>
                              </div>
                            </div>
                          );
                        })}

                        {(loading || updatingQty || cartLoading) && (
                          <CartLoadingOverlay />
                        )}
                      </div>
                    )}

                    <div className="px-5 py-4 space-y-3 text-[14px] text-text-secondary">
                      {(() => {
                        const totalItems = cart.reduce(
                          (sum, i) => sum + (i.quantity || 0),
                          0,
                        );
                        const subtotal = cart.reduce(
                          (sum, i) =>
                            sum + Number(i.price || 0) * (i.quantity || 0),
                          0,
                        );
                        return (
                          <>
                            <div className="flex justify-between border-t border-gray-200 pt-3">
                              <span>Total Items:</span>
                              <span>{totalItems}</span>
                            </div>
                            <div className="flex justify-between border-t border-gray-200 pt-3">
                              <span>Subtotal:</span>
                              <span>
                                {cartTotals ? (
                                  formatExact(cartTotals.exact.subtotal)
                                ) : (
                                  <ProductPrice
                                    price={subtotal}
                                    inline={true}
                                  />
                                )}
                              </span>
                            </div>
                            {cartTotals && cartTotals.shipping.minor > 0 && (
                              <div className="flex justify-between border-t border-gray-200 pt-3">
                                <span>Shipping:</span>
                                <span>
                                  {formatExact(cartTotals.exact.shipping)}
                                </span>
                              </div>
                            )}
                            {cartTotals && cartTotals.discount.minor > 0 && (
                              <div className="flex justify-between border-t border-gray-200 pt-3">
                                <span>Discount:</span>
                                <span>
                                  -{formatExact(cartTotals.exact.discount)}
                                </span>
                              </div>
                            )}
                            <div className="flex justify-between border-t border-gray-200 pt-3">
                              <span>Grand total:</span>
                              <span>
                                {quoteLoading ? (
                                  <TotalSpinner />
                                ) : cartTotals ? (
                                  formatExact(cartTotals.exact.total)
                                ) : (
                                  <ProductPrice
                                    price={subtotal}
                                    inline={true}
                                  />
                                )}
                              </span>
                            </div>
                          </>
                        );
                      })()}
                    </div>

                    <div className="px-5 pb-5">
                      <div className="flex gap-2">
                        <Link
                          href="/cart"
                          onClick={() => setIsCartOpen(false)}
                          className="font-button flex-1 h-[37.58px] flex items-center justify-center rounded-[4px] border border-line bg-card-bg text-text-secondary text-[14px] font-light hover:bg-surface-soft"
                        >
                          View Cart
                        </Link>
                        {canPurchase && (
                          <button
                            type="button"
                            onClick={() => {
                              if (cart.length === 0) {
                                errorMessage("Your cart is empty");
                                return;
                              }
                              setIsCartOpen(false);
                              router.push("/checkout");
                            }}
                            className="font-button flex-1 h-[37.58px] rounded-[4px] bg-confirmation hover:bg-confirmation-hover-light text-text-on-brand text-[14px] font-light"
                          >
                            Check out
                          </button>
                        )}
                      </div>
                    </div>
                  </div>
                </div>
              )}
            </div>
          </section>
        </div>

        {/* Wrapped search + SKU row (lg only: 1024–1279) */}
        <div className="hidden lg:flex xl:hidden items-center justify-between gap-4 px-7 pb-[32px]">
          <div className="relative w-[52%] max-w-[500px]">
            <GlobalSearchBar />
          </div>

          {canPurchase && (
            <div className="flex items-center">
              <input
                aria-label="Add SKU to Cart"
                type="text"
                value={skuInput}
                onChange={(e) => setSkuInput(e.target.value)}
                placeholder="Add SKU to Cart"
                className="w-[170px] h-[42px] border px-2 border-border-muted outline-none text-black rounded-l-sm text-[14px]!"
              />

              <div className="w-[48px] h-[42px] text-black flex items-center justify-center border-y border-r border-gray-300">
                <input
                  aria-label="SKU quantity"
                  type="number"
                  value={qty}
                  min={1}
                  onChange={(e) =>
                    setQty(Math.max(1, parseInt(e.target.value, 10) || 1))
                  }
                  className="w-full h-full text-center text-[14px]! bg-transparent outline-none [appearance:textfield] [&::-webkit-outer-spin-button]:appearance-none [&::-webkit-inner-spin-button]:appearance-none"
                  style={{ appearance: "textfield" }}
                  onFocus={(e) => e.target.select()}
                />
              </div>

              <button
                type="button"
                onClick={handleSkuCart}
                disabled={loading}
                className="h-[42px] px-[11px] bg-confirmation text-white text-[14px] disabled:opacity-70 rounded-r-sm whitespace-nowrap"
              >
                {loading ? "loading" : "Add to Cart"}
              </button>
            </div>
          )}
        </div>

        <div className="lg:hidden px-[21px] pt-[11px] pb-[21px]">
          {/* Below lg the link bar (which shows it on desktop) is hidden */}
          <StoreCreditBalance className="block pb-[11px] text-right text-[13px]" />
          <GlobalSearchBar onHideMenu={() => setBurgerMenuOpen(false)} />
        </div>
        {/* Mobile Burger Dropdown Menu (Only below lg) */}
        {burgerMenuOpen && (
          // <div className="lg:hidden absolute top-full left-0 right-0 w-full bg-white shadow-lg !z-[150] p-6 border-t border-gray-200 overflow-visible">
          <div className="lg:hidden fixed inset-0 top-[172.98px] left-0 right-0 bottom-0 bg-white z-150! p-6 overflow-y-auto overflow-x-visible">
            {/* // <div className="lg:hidden absolute top-full left-0 right-0 w-full bg-white shadow-lg !z-[150] p-6 border-t border-gray-200"> */}
            <div className="space-y-6">
              {/* Search Section */}
              {/* <div>
                <h3 className="text-black font-semibold text-lg mb-3">
                  Search Products
                </h3>
                <GlobalSearchBar />
              </div> */}
              <Link href={"/"} onClick={() => setBurgerMenuOpen(false)}>
                <div className="flex items-end justify-between px-4 py-2 border-b border-gray-100 hover:bg-gray-50">
                  <span className="text-gray-500 text-[15px] ">
                    All Categories
                  </span>
                  <span className="text-gray-400 text-lg">›</span>
                </div>
              </Link>
              {categories.map((cat) => (
                <Link
                  key={cat.id}
                  href={pathHref("/", cat?.slug)}
                  onClick={() => setBurgerMenuOpen(false)}
                >
                  <div className="flex items-center justify-between px-4 py-3 border-b border-gray-100 hover:bg-gray-50">
                    <span className="text-gray-500 text-[15px]">
                      {cat.name}
                    </span>
                    <span className="text-gray-400 text-lg">›</span>
                  </div>
                </Link>
              ))}

              {/* Add SKU Section */}
              {/* <div className="hidden sm:block">
                <h3 className="text-black font-semibold text-lg mb-3">
                  Quick Add to Cart
                </h3>
                <div className="flex items-center">
                  <input
                    type="text"
                    value={skuInput}
                    onChange={(e) => setSkuInput(e.target.value)}
                    placeholder="Add SKU to Cart"
                    onFocus={(e) => e.target.select()}
                    className="w-[50%] h-[42px] border px-2 border-border-muted outline-none text-black text-[14px]!"
                  />

                  <div className="w-[48px] h-[42px] text-black flex items-center justify-center border-y border-r border-gray-300">
                    <select
                      value={qty}
                      onChange={(e) =>
                        setQty(Math.max(1, parseInt(e.target.value, 10) || 1))
                      }
                      className="w-full h-full text-center text-[14px]! bg-transparent outline-none cursor-pointer"
                      aria-label="Quantity"
                    >
                      {Array.from({ length: 10 }, (_, i) => i + 1).map((n) => (
                        <option key={n} value={n}>
                          {n}
                        </option>
                      ))}
                    </select>
                  </div>

                  <button
                    type="button"
                    onClick={handleAddBySku}
                    disabled={adding}
                    className="flex-1 h-[42px] bg-confirmation text-white text-[14px] disabled:opacity-70"
                  >
                    {adding ? "..." : "Add"}
                  </button>
                </div>
              </div> */}

              {/* account */}

              <div className="hidden md:flex items-center gap-3">
                <Link
                  href="/cart"
                  aria-label="Cart"
                  className="w-10 h-10 flex items-center justify-center rounded"
                >
                  <FaShoppingCart className="text-black w-7 h-6" />
                </Link>

                <span className="w-10 h-10 bg-line text-black text-xl flex items-center justify-center rounded-full">
                  {totalCartItems || 0}
                </span>
              </div>

              {/* Account - only when logged in */}
              {/* {auth?.isAuthenticated && (
                <div>
                  <h3 className="text-black font-semibold text-lg mb-3">
                    Account
                  </h3>
                  <ul className="space-y-2 text-black">
                    <li className="hover:text-brand-primary cursor-pointer py-2 border-b">
                      <Link href={"/my-account/orders"}>
                        Orders
                      </Link>
                    </li>
                    <li className="hover:text-brand-primary cursor-pointer py-2 border-b">
                      <Link href={"/my-account/messages"}>
                        Messages
                      </Link>
                    </li>
                    <li className="hover:text-brand-primary cursor-pointer py-2 border-b">
                      <Link href={"/my-account/addresses"}>
                        Addresses
                      </Link>
                    </li>
                    <li className="hover:text-brand-primary cursor-pointer py-2 border-b">
                      <Link href={"/my-account/recently-viewed"}>
                        Recently Viewed
                      </Link>
                    </li>
                    <li className="hover:text-brand-primary cursor-pointer py-2 border-b">
                      <Link href={"/my-account/account-settings"}>
                        Account Settings
                      </Link>
                    </li>
                    <li onClick={handleLogout} className="hover:text-brand-primary cursor-pointer py-2">
                      Sign out
                    </li>
                  </ul>
                </div>
              )} */}
            </div>
          </div>
        )}

        {/* Old Mobile Dropdown */}
        {mobileOpen && (
          <div className="lg:hidden mt-4 space-y-4 px-4 pb-6">
            {/* Search */}
            <div className="relative w-full">
              <MobileSearchBar />
            </div>

            {/* Currency */}
            <div className="flex items-center gap-2">
              <Image
                src={usaFlag}
                alt="US Flag"
                className="w-5 h-5 sm:w-6 sm:h-6 rounded-full"
                loading="lazy"
              />
              <div className="flex flex-col">
                <span className="text-xs text-gray-300">Currency</span>
                <button
                  aria-label={`Currency: ${selectedCurrency}`}
                  onClick={() => setCurrencyOpen(!currencyOpen)}
                  className="flex items-center gap-1 text-sm font-semibold hover:text-blue-300"
                >
                  <span>{selectedCurrency}</span>
                  <FaChevronDown className="text-xs" />
                </button>
              </div>
            </div>

            {/* Account */}
            <div className="flex items-center gap-2">
              <FaUser className="h-5 w-5 sm:w-6 sm:h-6" />
              <div className="flex flex-col leading-tight">
                <p className="text-xs sm:text-sm font-semibold">Account</p>
                <div className="flex items-center gap-1">
                  <Link href={"/auth/login"}>
                    <button
                      aria-label="signIn"
                      className="text-xs sm:text-sm font-semibold hover:text-blue-300"
                    >
                      Sign In
                    </button>
                  </Link>
                  <span>/</span>
                  <Link href={"/auth/signup"}>
                    <button
                      aria-label="register"
                      className="text-xs sm:text-sm font-semibold hover:text-blue-300"
                    >
                      Register
                    </button>
                  </Link>
                </div>
              </div>
            </div>

            {/* Contact */}
            <div className="flex items-center gap-2">
              <FaHeadphones className="h-5 w-5 sm:w-6 sm:h-6" />
              <div className="flex flex-col leading-tight">
                <p className="text-xs sm:text-sm font-semibold">
                  <a href={contactInfo.email.href}>
                    {contactInfo.email.display}
                  </a>
                </p>
                <p className="text-xs sm:text-sm font-semibold">
                  <a href={contactInfo.phone.href}>
                    {contactInfo.phone.display}
                  </a>
                </p>
              </div>
            </div>
          </div>
        )}
      </nav>
      <ConfirmationModal
        open={showLogoutModal}
        onOpenChange={setShowLogoutModal}
        variant="warning"
        loading={auth?.loading}
        title="Confirm Logout?"
        description="Are you sure you want to logout?"
        onConfirm={handleConfirmLogout}
      />
    </div>
  );
};

export default Navbar;
