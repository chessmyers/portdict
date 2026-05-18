import { NextRequest } from "next/server";
import { suggestSearch, toSuggestionResponseItem } from "@/lib/search";

export const dynamic = "force-dynamic";

export async function GET(request: NextRequest) {
  const query = request.nextUrl.searchParams.get("q") ?? "";
  const limitParam = request.nextUrl.searchParams.get("limit");
  const limit = limitParam ? Number.parseInt(limitParam, 10) : undefined;

  try {
    const suggestions = await suggestSearch(query, { limit });

    return Response.json(suggestions.map(toSuggestionResponseItem));
  } catch (error) {
    console.error("Failed to load search suggestions.", error);

    return Response.json(
      { error: "Failed to load search suggestions." },
      { status: 500 },
    );
  }
}
