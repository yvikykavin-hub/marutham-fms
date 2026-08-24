import { NextResponse } from "next/server";
import { createClient } from "@supabase/supabase-js";

export async function GET() {
  try {
    // Service role, server side only — same pattern as
    // app/app/api/auth/login/route.ts.
    const admin = createClient(process.env.NEXT_PUBLIC_SUPABASE_URL!, process.env.SUPABASE_SERVICE_ROLE_KEY!, {
      auth: { persistSession: false },
    });

    // Use Supabase's built-in pg_database_size via rpc.
    // This works on all Supabase projects without custom functions
    const { data, error } = await admin.rpc("pg_database_size", { database_name: "postgres" });

    if (error) {
      // Fallback: query information_schema to estimate size from table stats
      const { data: statsData, error: statsError } = await admin
        .from("information_schema.tables")
        .select("table_name")
        .eq("table_schema", "public");

      if (statsError) {
        return NextResponse.json({
          success: false,
          useEstimate: true,
        });
      }

      return NextResponse.json({
        success: false,
        useEstimate: true,
        tableCount: statsData?.length || 0,
      });
    }

    return NextResponse.json({
      success: true,
      bytes: Number(data),
    });
  } catch {
    return NextResponse.json({
      success: false,
      useEstimate: true,
    });
  }
}
