"use client";

import { create } from "zustand";
import type { Filled } from "@/core/fill";

/** What the Add sheet is showing, if it is up. */
interface AddState { open: boolean; /** The form asked for, or none for the whole list. */ form: string | null; items: Filled[]; show: (form?: string | null, items?: Filled[]) => void; hide: () => void }
export const useAdd = create<AddState>()((set) => ({ open: false, form: null, items: [], show: (form = null, items = []) => set({ open: true, form, items }), hide: () => set({ open: false }) }));
