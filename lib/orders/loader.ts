import "server-only";
import type { SupabaseClient } from "@supabase/supabase-js";
import type { OrderHubRow, StaffOption } from "@/components/orders/OrdersHub";

const ORDER_SELECT = [
  "id",
  "order_code",
  "student_id",
  "student_code",
  "student_full_name",
  "student_email",
  "student_phone_country_code",
  "student_whatsapp",
  "student_country",
  "student_city",
  "student_institution_type",
  "student_institution_name",
  "service_id",
  "academic_level",
  "subject",
  "requested_support",
  "deadline",
  "referencing_style",
  "instructions",
  "delivery_notes",
  "status",
  "assigned_to",
  "integrity_flag",
  "workspace_revision",
  "created_at",
  "updated_at",
].join(",");

export async function loadOrdersForHub(
  supabase: SupabaseClient,
  opts: {
    scope: "all" | "student" | "assigned";
    userId: string;
    page?: number;
    pageSize?: number;
    includeStaff?: boolean;
  },
): Promise<{
  rows: OrderHubRow[];
  staffOptions: StaffOption[];
  error?: string;
}> {
  const page = Math.max(1, opts.page || 1);
  const pageSize = opts.pageSize || 100;
  const from = (page - 1) * pageSize;
  const to = from + pageSize - 1;

  let query = supabase
    .from("orders")
    .select(ORDER_SELECT)
    .order("created_at", { ascending: false })
    .range(from, to);

  if (opts.scope === "student") {
    query = query.eq("student_id", opts.userId);
  } else if (opts.scope === "assigned") {
    query = query.eq("assigned_to", opts.userId);
  }

  const [ordersRes, servicesRes, staffRes] = await Promise.all([
    query,
    supabase.from("services").select("id,title").limit(200),
    opts.includeStaff
      ? supabase.rpc("get_assignable_staff")
      : Promise.resolve({ data: [] as StaffOption[], error: null }),
  ]);

  if (ordersRes.error) {
    return {
      rows: [],
      staffOptions: [],
      error: `Orders could not be loaded (${ordersRes.error.code || "error"}): ${ordersRes.error.message}`,
    };
  }

  const rawOrders = (ordersRes.data || []) as any[];
  const svcMap = new Map((servicesRes.data || []).map((s: any) => [s.id, s.title]));

  // Count files & completed deliverables per order in one batched query
  const fileCounts = new Map<string, { total: number; deliverables: number }>();
  if (rawOrders.length > 0) {
    const ids = rawOrders.map((o) => o.id);
    const { data: filesData } = await supabase
      .from("order_files")
      .select("order_id,is_deliverable,file_category")
      .in("order_id", ids)
      .limit(2000);
    for (const f of filesData || []) {
      const cur = fileCounts.get(f.order_id) || { total: 0, deliverables: 0 };
      cur.total += 1;
      if (
        f.is_deliverable ||
        f.file_category === "completed_work" ||
        f.file_category === "feedback_review"
      ) {
        cur.deliverables += 1;
      }
      fileCounts.set(f.order_id, cur);
    }
  }

  const rows: OrderHubRow[] = rawOrders.map((o) => {
    const counts = fileCounts.get(o.id);
    return {
      ...o,
      order_code: o.order_code || o.id,
      service_title: o.service_id ? svcMap.get(o.service_id) || null : null,
      file_count: counts?.total || 0,
      deliverable_count: counts?.deliverables || 0,
    };
  });

  return {
    rows,
    staffOptions: ((staffRes as any)?.data || []) as StaffOption[],
  };
}
