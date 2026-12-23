import { z } from "zod";
import type { McpServer } from "@modelcontextprotocol/sdk/server/mcp.js";
import { ghlRequest } from "../services/ghl-client.js";
import { toolResult, withErrorHandling } from "./helpers.js";

const locationIdField = z.string().describe("Subaccount ID (obtained via ghl_locations_list)");

export function registerMediaTools(server: McpServer): void {
  server.registerTool(
    "ghl_medias_list",
    {
      title: "List Media Library Files",
      description: "Lists uploaded images, documents, and media files in a subaccount media library.",
      inputSchema: {
        locationId: locationIdField,
        type: z.enum(["file", "folder"]).default("file"),
        query: z.string().optional().describe("Search by file name"),
        parentId: z.string().optional().describe("Folder ID to list inside"),
        limit: z.number().int().min(1).max(100).default(20),
        offset: z.number().int().min(0).default(0),
      },
      annotations: { readOnlyHint: true, openWorldHint: true },
    },
    withErrorHandling(
      async ({
        locationId,
        type,
        query,
        parentId,
        limit,
        offset,
      }: {
        locationId: string;
        type: string;
        query?: string;
        parentId?: string;
        limit: number;
        offset: number;
      }) => {
        // sortBy, sortOrder and type are required by this endpoint.
        const data = await ghlRequest({
          method: "GET",
          path: "/medias/files",
          locationId,
          query: {
            altId: locationId,
            altType: "location",
            type,
            query,
            parentId,
            sortBy: "createdAt",
            sortOrder: "desc",
            limit,
            offset,
          },
        });
        return toolResult(data);
      },
    ),
  );
}
