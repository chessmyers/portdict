import { NextRequest } from "next/server";
import {
  suggestSearch,
  toSuggestionResponseItem,
  validateSearchQuery,
} from "@/lib/search";

export const dynamic = "force-dynamic";

export async function GET(request: NextRequest) {
  const query = request.nextUrl.searchParams.get("q") ?? "";
  const limitParam = request.nextUrl.searchParams.get("limit");
  const validation = validateSearchQuery(query);

  if (!validation.ok) {
    if (validation.code === "empty") {
      return Response.json([]);
    }

    return Response.json(
      { error: validation.message },
      { status: 400 },
    );
  }

  const limit = parseSuggestionLimit(limitParam);

  if (limitParam !== null && limit === null) {
    return Response.json(
      { error: "Limit must be a whole number from 1 to 10." },
      { status: 400 },
    );
  }

  try {
    const suggestions = await suggestSearch(validation.query, {
      limit: limit ?? undefined,
    });

    return Response.json(suggestions.map(toSuggestionResponseItem));
  } catch (error) {
    console.error("Failed to load search suggestions.", error);

    return Response.json(
      { error: "Failed to load search suggestions." },
      { status: 500 },
    );
  }
}

function parseSuggestionLimit(value: string | null) {
  if (value === null) {
    return undefined;
  }

  if (!/^\d+$/.test(value)) {
    return null;
  }

  const limit = Number(value);

  return Number.isSafeInteger(limit) && limit >= 1 && limit <= 10
    ? limit
    : null;
}
