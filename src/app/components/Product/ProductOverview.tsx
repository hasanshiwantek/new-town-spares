import Link from "next/link";
import { decode } from "html-entities";
import { getProductInfo } from "@/utils/product";

const ProductOverview = ({ product }: { product: any }) => {
  const { brandUrl } = getProductInfo(product);


  const customFields = product?.customFields?.filter(
    (item: { name: string; value: string }) => item.name && item.value
  )
  const decodedHtml = decode(
    product?.description?.replace(/<pre[^>]*>/gi, "")?.replace(/<\/pre>/gi, "")
  );
  return (
    <section className="my-8" aria-labelledby="product-overview-heading">
      <div className="w-full max-w-[1719px] flex flex-col ">
        <div className="flex flex-col gap-8">
        </div>

        {/* Product Details Section */}
        <section className="border" aria-labelledby="product-details-heading">
          <div className="px-[21px] py-[21px]">
            <h2 className="text-[20px] leading-[24px] font-light text-text-secondary mb-[14px]">
              Description
            </h2>

            <div
              // className="text-[16px] leading-[24px] text-text-secondary"
              className="
    p-4
    bg-surface-subtle
    text-[14px]
    text-text-primary
    prose
    max-w-none
    break-words
    [&_*]:max-w-full
    [&_img]:max-w-full
    [&_img]:h-auto
    [&_table]:w-full
    [&_pre]:whitespace-pre-wrap
    [&_pre]:break-words
  "
              dangerouslySetInnerHTML={{
                __html: decodedHtml || "No description available for this product.",
              }}
            />
          </div>

          {customFields?.length > 0 && (
            <>
              <div className="px-[21px] pt-[21px]">
                <h2 className="text-[20px] leading-[24px] font-light text-text-secondary">
                  Details
                </h2>
              </div>

              <hr className="mx-[21px] my-3 border-t-2 border-text-secondary" />

              <div className="px-[21px] pb-[21px]">
                <dl className="space-y-2">
                  {customFields?.map(
                    (
                      item: {
                        name: string;
                        value: string;
                      },
                      index: number
                    ) => (
                      <div
                        key={index}
                        className={`grid grid-cols-[180px_1fr] lg:grid-cols-[350px_1fr] items-center p-2 ${index % 2 === 0 ? "bg-surface-subtle" : ""
                          }`}
                      >
                        <dt>{item.name}</dt>

                        <dd>
                          {item.name === "Brand" && brandUrl ? (
                            <Link href={brandUrl}>
                              {item.value}
                            </Link>
                          ) : (
                            item.value
                          )}
                        </dd>
                      </div>
                    )
                  )}
                </dl>
              </div>
            </>
          )}
        </section>
      </div>
    </section>
  );
};

export default ProductOverview;
