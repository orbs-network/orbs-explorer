import { getTwapProducts } from "@/lib/twap-products";

export async function GET(request: Request) {
  try {
    const report = await getTwapProducts(request.signal);
    return Response.json(
      new URL(request.url).searchParams.has("versions")
        ? report
        : report.products,
    );
  } catch {
    return Response.json(
      { error: "Product logs unavailable" },
      { status: 503 },
    );
  }
}
