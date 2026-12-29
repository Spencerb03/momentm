import type { Metadata } from "next";
import { Suspense } from "react";
import FoodLog from "./FoodLog";

export const metadata: Metadata = { title: "Nutrition" };

export default function NutritionPage() {
  return <Suspense fallback={null}><FoodLog /></Suspense>;
}
