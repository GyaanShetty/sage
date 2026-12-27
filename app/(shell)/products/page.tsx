import { Suspense } from "react";
import type { Metadata } from "next";
import { ProductsView } from "@/features/products/products-view";

export const metadata: Metadata = { title: "Products" };

export default function ProductsPage() {
  return <Suspense><ProductsView /></Suspense>;
}
