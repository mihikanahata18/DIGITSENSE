import fs from "node:fs/promises";
import path from "node:path";
import { createClient, type SupabaseClient } from "@supabase/supabase-js";
import type {
  HistoricalPricePoint,
  SavedProductRecord,
  SearchHistoryEntry,
  SearchResponse,
} from "@/types/dealsense";
import { generateId } from "@/lib/utils";

interface LocalStoreFile {
  history: SearchHistoryEntry[];
  saved: SavedProductRecord[];
  price_history: Array<HistoricalPricePoint & { canonical_label: string }>;
}

const LOCAL_STORE_PATH = path.join(process.cwd(), "data", "dealsense-store.json");

export function isSupabaseConfigured(): boolean {
  const url = process.env.NEXT_PUBLIC_SUPABASE_URL?.trim();
  const key =
    process.env.SUPABASE_SERVICE_ROLE_KEY?.trim() ||
    process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY?.trim();
  return Boolean(url && key);
}

function getSupabaseClient(): SupabaseClient | null {
  if (!isSupabaseConfigured()) return null;
  const url = process.env.NEXT_PUBLIC_SUPABASE_URL!.trim();
  const key = (
    process.env.SUPABASE_SERVICE_ROLE_KEY?.trim() ||
    process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY?.trim()
  )!;
  return createClient(url, key, {
    auth: { persistSession: false },
  });
}

async function readLocalStore(): Promise<LocalStoreFile> {
  try {
    const raw = await fs.readFile(LOCAL_STORE_PATH, "utf-8");
    const parsed = JSON.parse(raw) as Partial<LocalStoreFile>;
    return {
      history: Array.isArray(parsed.history) ? parsed.history : [],
      saved: Array.isArray(parsed.saved) ? parsed.saved : [],
      price_history: Array.isArray(parsed.price_history)
        ? parsed.price_history
        : [],
    };
  } catch {
    return { history: [], saved: [], price_history: [] };
  }
}

async function writeLocalStore(data: LocalStoreFile): Promise<void> {
  await fs.mkdir(path.dirname(LOCAL_STORE_PATH), { recursive: true });
  await fs.writeFile(LOCAL_STORE_PATH, JSON.stringify(data, null, 2), "utf-8");
}

export async function saveSearchRun(search: SearchResponse): Promise<void> {
  const supabase = getSupabaseClient();
  if (supabase) {
    try {
      const { error: runErr } = await supabase.from("search_runs").insert({
        id: search.search_id.replace(/^ds_/, ""),
        raw_query: search.spec.raw_query,
        canonical_label: search.spec.canonical_label,
        spec: search.spec,
        recommendation: search.recommendation,
        pipeline_metadata: search.pipeline_metadata,
        created_at: search.created_at,
        created_at_ist: search.created_at_ist,
      });

      if (!runErr) {
        const runUuid = search.search_id.replace(/^ds_/, "");
        const quoteRows = search.results.map((r) => ({
          search_run_id: runUuid,
          retailer: r.retailer,
          listed_title: r.listed_title,
          matched_variant: r.matched_variant,
          listed_price: r.listed_price,
          mrp: r.mrp,
          discount_pct: r.discount_pct,
          seller: r.seller,
          availability: r.availability,
          delivery_estimate: r.delivery_estimate,
          offers: r.offers,
          effective_price: r.effective_price,
          calculation_basis: r.calculation_basis,
          match_confidence: r.match_confidence,
          product_url: r.product_url,
          image_url: r.image_url,
          retrieved_at: r.retrieved_at,
          retrieved_at_ist: r.retrieved_at_ist,
          verification_status: r.verification_status,
          failure_reason: r.failure_reason,
        }));
        await supabase.from("retailer_quotes").insert(quoteRows);

        const historyRows = search.results
          .filter(
            (r) =>
              r.listed_price !== null &&
              (r.verification_status === "Verified" ||
                r.verification_status === "Partially verified")
          )
          .map((r) => ({
            canonical_label: search.spec.canonical_label,
            retailer: r.retailer,
            listed_price: r.listed_price,
            effective_price: r.effective_price,
            verification_status: r.verification_status,
            product_url: r.product_url,
            recorded_at: r.retrieved_at,
            recorded_at_ist: r.retrieved_at_ist,
          }));

        if (historyRows.length > 0) {
          await supabase.from("price_history").insert(historyRows);
        }
        return;
      }
    } catch (err) {
      console.warn("[DealSense Store] Supabase insert failed, falling back to local store:", err);
    }
  }

  const store = await readLocalStore();
  const entry: SearchHistoryEntry = {
    id: search.search_id,
    raw_query: search.spec.raw_query,
    canonical_label: search.spec.canonical_label,
    spec: search.spec,
    results: search.results,
    recommendation: search.recommendation,
    created_at: search.created_at,
    created_at_ist: search.created_at_ist,
  };
  store.history = [entry, ...store.history].slice(0, 40);

  for (const r of search.results) {
    if (
      r.listed_price !== null &&
      (r.verification_status === "Verified" ||
        r.verification_status === "Partially verified")
    ) {
      store.price_history.push({
        canonical_label: search.spec.canonical_label,
        recorded_at: r.retrieved_at,
        recorded_at_ist: r.retrieved_at_ist,
        retailer: r.retailer,
        listed_price: r.listed_price,
        effective_price: r.effective_price,
        verification_status: r.verification_status,
      });
    }
  }
  store.price_history = store.price_history.slice(-300);
  await writeLocalStore(store);
}

export async function getHistoricalPricesForLabel(
  canonicalLabel: string
): Promise<HistoricalPricePoint[]> {
  const supabase = getSupabaseClient();
  if (supabase) {
    try {
      const { data, error } = await supabase
        .from("price_history")
        .select(
          "recorded_at, recorded_at_ist, retailer, listed_price, effective_price, verification_status"
        )
        .eq("canonical_label", canonicalLabel)
        .order("recorded_at", { ascending: true })
        .limit(100);
      if (!error && data) {
        return data as HistoricalPricePoint[];
      }
    } catch {
      // fallback below
    }
  }

  const store = await readLocalStore();
  return store.price_history
    .filter(
      (p) => p.canonical_label.toLowerCase() === canonicalLabel.toLowerCase()
    )
    .map((p) => ({
      recorded_at: p.recorded_at,
      recorded_at_ist: p.recorded_at_ist,
      retailer: p.retailer,
      listed_price: p.listed_price,
      effective_price: p.effective_price,
      verification_status: p.verification_status,
    }));
}

export async function listSearchHistory(): Promise<SearchHistoryEntry[]> {
  const supabase = getSupabaseClient();
  if (supabase) {
    try {
      const { data: runs, error } = await supabase
        .from("search_runs")
        .select("*, retailer_quotes(*)")
        .order("created_at", { ascending: false })
        .limit(25);
      if (!error && runs) {
        return runs.map((run) => ({
          id: run.id,
          raw_query: run.raw_query,
          canonical_label: run.canonical_label,
          spec: run.spec,
          results: run.retailer_quotes ?? [],
          recommendation: run.recommendation,
          created_at: run.created_at,
          created_at_ist: run.created_at_ist,
        })) as SearchHistoryEntry[];
      }
    } catch {
      // fallback below
    }
  }

  const store = await readLocalStore();
  return store.history;
}

export async function listSavedProducts(): Promise<SavedProductRecord[]> {
  const supabase = getSupabaseClient();
  if (supabase) {
    try {
      const { data, error } = await supabase
        .from("saved_products")
        .select("*")
        .order("created_at", { ascending: false })
        .limit(50);
      if (!error && data) return data as SavedProductRecord[];
    } catch {
      // fallback below
    }
  }
  const store = await readLocalStore();
  return store.saved;
}

export async function saveProductRecord(
  input: Omit<SavedProductRecord, "id" | "created_at">
): Promise<SavedProductRecord> {
  const record: SavedProductRecord = {
    ...input,
    id: generateId("saved").replace(/^saved_/, ""),
    created_at: new Date().toISOString(),
  };

  const supabase = getSupabaseClient();
  if (supabase) {
    try {
      const { data, error } = await supabase
        .from("saved_products")
        .insert({
          canonical_label: record.canonical_label,
          spec: record.spec,
          best_retailer: record.best_retailer,
          best_effective_price: record.best_effective_price,
          best_product_url: record.best_product_url,
          last_search_run_id: record.last_search_run_id?.replace(/^ds_/, "") || null,
          last_retrieved_at_ist: record.last_retrieved_at_ist,
        })
        .select()
        .single();
      if (!error && data) return data as SavedProductRecord;
    } catch {
      // fallback below
    }
  }

  const store = await readLocalStore();
  // Deduplicate by canonical_label
  store.saved = [
    record,
    ...store.saved.filter(
      (s) =>
        s.canonical_label.toLowerCase() !== record.canonical_label.toLowerCase()
    ),
  ];
  await writeLocalStore(store);
  return record;
}

export async function removeSavedProduct(id: string): Promise<void> {
  const supabase = getSupabaseClient();
  if (supabase) {
    try {
      await supabase.from("saved_products").delete().eq("id", id);
    } catch {
      // ignore
    }
  }
  const store = await readLocalStore();
  store.saved = store.saved.filter((s) => s.id !== id);
  await writeLocalStore(store);
}

export async function deleteHistoryEntry(id: string): Promise<void> {
  const supabase = getSupabaseClient();
  if (supabase) {
    try {
      await supabase.from("search_runs").delete().eq("id", id);
    } catch {
      // ignore
    }
  }
  const store = await readLocalStore();
  store.history = store.history.filter((h) => h.id !== id);
  await writeLocalStore(store);
}
