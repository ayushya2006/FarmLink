import { createServerClient } from "@supabase/ssr";
import { NextResponse, type NextRequest } from "next/server";
import { getSupabaseConfig } from "@/lib/supabase/config";
import { summarizeSupabaseError } from "@/lib/supabase/diagnostics";

export async function proxy(request: NextRequest) {
  let response = NextResponse.next({ request });
  let config: ReturnType<typeof getSupabaseConfig>;
  try {
    config = getSupabaseConfig();
  } catch {
    if (request.nextUrl.pathname.startsWith("/auth/") || request.nextUrl.pathname === "/auth") return response;
    return NextResponse.redirect(new URL("/auth/login?error=configuration", request.url));
  }
  const supabase = createServerClient(config.url, config.anonKey, {
    cookies: {
      getAll() { return request.cookies.getAll(); },
      setAll(cookiesToSet) {
        cookiesToSet.forEach(({ name, value }) => request.cookies.set(name, value));
        response = NextResponse.next({ request });
        cookiesToSet.forEach(({ name, value, options }) => response.cookies.set(name, value, options));
      },
    },
  });
  let user = null;
  try {
    const result = await supabase.auth.getUser();
    if (result.error) {
      const status = "status" in result.error && typeof result.error.status === "number" ? result.error.status : undefined;
      if (result.error.name !== "AuthSessionMissingError" && status !== 401) {
        console.error("[FarmLink] Supabase proxy session refresh returned an error", summarizeSupabaseError(result.error));
        return response;
      }
    }
    user = result.data.user;
  } catch (error) {
    console.error("[FarmLink] Supabase proxy session refresh failed", summarizeSupabaseError(error));
    // Preserve the request. The page/API layer must not turn an infrastructure
    // failure into an authentication or authorization response.
    return response;
  }
  const pathname = request.nextUrl.pathname;
  const isAuthRoute = pathname.startsWith("/auth/") || pathname === "/auth";
  const isProtected = pathname === "/" || pathname.startsWith("/dashboard");
  if (isProtected && !user) return NextResponse.redirect(new URL(`/auth/login?next=${encodeURIComponent(pathname)}`, request.url));
  if (isAuthRoute && user && !pathname.includes("/callback") && !pathname.includes("/verify")) return NextResponse.redirect(new URL("/", request.url));
  return response;
}

export const config = { matcher: ["/", "/dashboard/:path*", "/listings/:path*", "/marketplace/:path*", "/api/:path*", "/auth/:path*"] };
