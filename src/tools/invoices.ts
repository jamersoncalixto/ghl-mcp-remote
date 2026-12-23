import { z } from "zod";
import type { McpServer } from "@modelcontextprotocol/sdk/server/mcp.js";
import { ghlRequest } from "../services/ghl-client.js";
import { toolResult, withErrorHandling } from "./helpers.js";

const locationIdField = z.string().describe("Subaccount ID (obtained via ghl_locations_list)");

interface ContactResponse {
  contact: {
    id: string;
    firstName?: string;
    lastName?: string;
    contactName?: string;
    companyName?: string;
    email?: string;
    phone?: string;
  };
}

export function registerInvoiceTools(server: McpServer): void {
  server.registerTool(
    "ghl_invoices_list",
    {
      title: "List Invoices",
      description: "Lists invoices in a subaccount, optionally filtered by status, contact, or search text.",
      inputSchema: {
        locationId: locationIdField,
        status: z.string().optional().describe("Filter by invoice status (e.g. draft, sent, paid, void, partially_paid)"),
        contactId: z.string().optional(),
        search: z.string().optional().describe("Search by invoice name or number"),
        limit: z.number().int().min(1).max(100).default(20),
        offset: z.number().int().min(0).default(0),
      },
      annotations: { readOnlyHint: true, openWorldHint: true },
    },
    withErrorHandling(
      async ({
        locationId,
        status,
        contactId,
        search,
        limit,
        offset,
      }: {
        locationId: string;
        status?: string;
        contactId?: string;
        search?: string;
        limit: number;
        offset: number;
      }) => {
        // limit and offset are both required by this endpoint.
        const data = await ghlRequest({
          method: "GET",
          path: "/invoices/",
          locationId,
          query: { altId: locationId, altType: "location", status, contactId, search, limit, offset },
        });
        return toolResult(data);
      },
    ),
  );

  server.registerTool(
    "ghl_invoices_get",
    {
      title: "Get Invoice",
      description: "Returns invoice details by invoiceId.",
      inputSchema: { locationId: locationIdField, invoiceId: z.string() },
      annotations: { readOnlyHint: true, openWorldHint: true },
    },
    withErrorHandling(async ({ locationId, invoiceId }: { locationId: string; invoiceId: string }) => {
      const data = await ghlRequest({
        method: "GET",
        path: `/invoices/${invoiceId}`,
        locationId,
        query: { altId: locationId, altType: "location" },
      });
      return toolResult(data);
    }),
  );

  server.registerTool(
    "ghl_invoices_create",
    {
      title: "Create Invoice",
      description:
        "Creates a draft invoice for a contact in a subaccount. The contact's name, email and phone are filled in automatically. " +
        "The invoice is created as a draft; it is not sent to the contact.",
      inputSchema: {
        locationId: locationIdField,
        name: z.string().describe("Invoice name, e.g. 'Fall tuition - October'"),
        contactId: z.string().describe("Contact ID of the customer"),
        currency: z.string().default("USD"),
        issueDate: z.string().optional().describe("Issue date, YYYY-MM-DD (defaults to today)"),
        dueDate: z.string().optional().describe("Due date, YYYY-MM-DD"),
        lineItems: z
          .array(
            z.object({
              name: z.string(),
              amount: z.number().describe("Unit price, in currency units (e.g. 99.9)"),
              qty: z.number().default(1),
              description: z.string().optional(),
            }),
          )
          .min(1),
        businessName: z.string().optional().describe("Business name shown on the invoice (defaults to the subaccount's)"),
        termsNotes: z.string().optional(),
        liveMode: z.boolean().default(true).describe("false creates a test-mode invoice"),
      },
      annotations: { destructiveHint: false, idempotentHint: false, openWorldHint: true },
    },
    withErrorHandling(
      async (args: {
        locationId: string;
        name: string;
        contactId: string;
        currency: string;
        issueDate?: string;
        dueDate?: string;
        lineItems: { name: string; amount: number; qty: number; description?: string }[];
        businessName?: string;
        termsNotes?: string;
        liveMode: boolean;
      }) => {
        const { locationId } = args;
        const { contact } = await ghlRequest<ContactResponse>({
          method: "GET",
          path: `/contacts/${args.contactId}`,
          locationId,
        });
        const contactName =
          contact.contactName ?? ([contact.firstName, contact.lastName].filter(Boolean).join(" ") || "Customer");

        const data = await ghlRequest({
          method: "POST",
          path: "/invoices/",
          locationId,
          body: {
            altId: locationId,
            altType: "location",
            name: args.name,
            title: "INVOICE",
            currency: args.currency,
            issueDate: args.issueDate ?? new Date().toISOString().slice(0, 10),
            dueDate: args.dueDate,
            liveMode: args.liveMode,
            termsNotes: args.termsNotes,
            businessDetails: args.businessName ? { name: args.businessName } : {},
            contactDetails: {
              id: contact.id,
              name: contactName,
              email: contact.email ?? "",
              phoneNo: contact.phone ?? "",
              companyName: contact.companyName,
            },
            sentTo: { email: contact.email ? [contact.email] : [] },
            discount: { type: "percentage", value: 0 },
            items: args.lineItems.map((item) => ({
              name: item.name,
              description: item.description,
              amount: item.amount,
              qty: item.qty,
              currency: args.currency,
              type: "one_time",
            })),
          },
        });
        return toolResult(data);
      },
    ),
  );
}
