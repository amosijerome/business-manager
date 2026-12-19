import { Router, Response, NextFunction } from 'express';
import { PrismaClient } from '@prisma/client';
import { authenticate } from '../middleware/auth';
import { AuthRequest } from '../types';

const router = Router();
const prisma = new PrismaClient();

/**
 * Fetch live data from multiple FREE sources - no API key needed.
 * Uses DuckDuckGo Instant Answer, Wikipedia, and wttr.in
 */
async function fetchFreeWebData(query: string): Promise<string | null> {
  const results: string[] = [];

  try {
    // Source 1: DuckDuckGo Instant Answer API (completely free, no key)
    const ddgUrl = `https://api.duckduckgo.com/?q=${encodeURIComponent(query)}&format=json&no_html=1&skip_disambig=1`;
    const ddgRes = await fetch(ddgUrl, { signal: AbortSignal.timeout(5000) });
    if (ddgRes.ok) {
      const ddgData = (await ddgRes.json()) as {
        AbstractText?: string;
        AbstractSource?: string;
        AbstractURL?: string;
        Answer?: string;
        RelatedTopics?: { Text?: string; FirstURL?: string }[];
      };
      if (ddgData.Answer) {
        results.push(`📌 Quick Answer: ${ddgData.Answer}`);
      }
      if (ddgData.AbstractText && ddgData.AbstractText.length > 50) {
        results.push(`📖 ${ddgData.AbstractSource || 'Reference'}: ${ddgData.AbstractText}\n   Source: ${ddgData.AbstractURL || ''}`);
      }
      if (ddgData.RelatedTopics && ddgData.RelatedTopics.length > 0) {
        const topics = ddgData.RelatedTopics.slice(0, 3)
          .filter(t => t.Text)
          .map(t => `• ${t.Text}`);
        if (topics.length > 0) results.push(`🔗 Related Info:\n${topics.join('\n')}`);
      }
    }
  } catch { /* silent fail */ }

  try {
    // Source 2: Wikipedia Search API (free, no key needed)
    const wikiUrl = `https://en.wikipedia.org/api/rest_v1/page/summary/${encodeURIComponent(query.replace(/ /g, '_'))}`;
    const wikiRes = await fetch(wikiUrl, { signal: AbortSignal.timeout(5000) });
    if (wikiRes.ok) {
      const wikiData = (await wikiRes.json()) as { extract?: string; title?: string; content_urls?: { desktop?: { page?: string } } };
      if (wikiData.extract && wikiData.extract.length > 100) {
        results.push(`📚 Wikipedia (${wikiData.title}): ${wikiData.extract.substring(0, 400)}...\n   Source: ${wikiData.content_urls?.desktop?.page || 'wikipedia.org'}`);
      }
    }
  } catch { /* silent fail */ }

  try {
    // Source 3: REST Countries / Exchange rates for business queries
    if (/exchange|currency|dollar|shilling|forex|usd|kes|eur/i.test(query)) {
      const fxRes = await fetch('https://open.er-api.com/v6/latest/USD', { signal: AbortSignal.timeout(5000) });
      if (fxRes.ok) {
        const fxData = (await fxRes.json()) as { rates?: Record<string, number>; time_last_update_utc?: string };
        if (fxData.rates) {
          const relevantRates = ['KES', 'UGX', 'TZS', 'NGN', 'GHS', 'ZAR', 'EUR', 'GBP'].map(c =>
            fxData.rates![c] ? `${c}: ${fxData.rates![c].toFixed(2)}` : null
          ).filter(Boolean);
          results.push(`💱 Live Exchange Rates (1 USD as of ${fxData.time_last_update_utc?.split(' ').slice(0,4).join(' ')}):\n${relevantRates.join(' | ')}`);
        }
      }
    }
  } catch { /* silent fail */ }

  return results.length > 0 ? results.join('\n\n') : null;
}

/**
 * Build a helpful response from business data alone (used when OpenAI is unavailable).
 */
function buildMockResponse(
  message: string,
  ctx: {
    recentSales: { count: number; totalRevenue: number };
    lowStockProducts: { name: string; currentStock: number; reorderLevel: number }[];
    overdueInvoices: { invoiceNumber: string; totalAmount: unknown; dueDate: unknown }[];
    topCustomers: { fullName: string; totalSpent: unknown }[];
  }
): string {
  const lc = message.toLowerCase();

  if (/sale|revenue|income/.test(lc)) {
    return `In the last 30 days you made ${ctx.recentSales.count} sale(s) with total revenue of ${ctx.recentSales.totalRevenue}. ${ctx.recentSales.count === 0 ? 'No sales recorded yet. Consider running a promotion.' : 'Keep up the momentum!'}`;
  }

  if (/stock|inventory|product/.test(lc)) {
    if (ctx.lowStockProducts.length === 0) {
      return 'All products are adequately stocked.';
    }
    return `You have ${ctx.lowStockProducts.length} low-stock product(s): ${ctx.lowStockProducts.map((p) => `${p.name} (${p.currentStock} left, reorder at ${p.reorderLevel})`).join(', ')}. Consider restocking soon.`;
  }

  if (/invoice|payment|overdue|owe/.test(lc)) {
    if (ctx.overdueInvoices.length === 0) {
      return 'No overdue invoices. All payments are up to date.';
    }
    return `You have ${ctx.overdueInvoices.length} overdue invoice(s): ${ctx.overdueInvoices.map((i) => i.invoiceNumber).join(', ')}. Follow up with customers to collect outstanding payments.`;
  }

  if (/customer|client|top/.test(lc)) {
    if (ctx.topCustomers.length === 0) {
      return 'No customer purchase data available yet.';
    }
    return `Your top customers are: ${ctx.topCustomers.map((c) => `${c.fullName} (${c.totalSpent})`).join(', ')}.`;
  }

  return `Here is a snapshot of your business:
- Sales (last 30 days): ${ctx.recentSales.count} transactions, revenue: ${ctx.recentSales.totalRevenue}
- Low stock items: ${ctx.lowStockProducts.length}
- Overdue invoices: ${ctx.overdueInvoices.length}
- Top customer: ${ctx.topCustomers[0]?.fullName ?? 'N/A'}
To get full AI analysis, configure OPENAI_API_KEY in the backend environment.`;
}

/**
 * @route   POST /api/ai/chat
 * @desc    Business AI Assistant — answers questions using live business data
 * @access  Private (authenticate)
 */
router.post(
  '/chat',
  authenticate,
  async (req: AuthRequest, res: Response, next: NextFunction) => {
    try {
      const { message, context } = req.body as { message?: string; context?: object };

      if (!message || typeof message !== 'string' || message.trim().length === 0) {
        return res.status(400).json({ success: false, message: 'message is required' });
      }

      const businessId = req.user!.businessId;
      const thirtyDaysAgo = new Date(Date.now() - 30 * 24 * 60 * 60 * 1000);
      const now = new Date();

      // Fetch business context data in parallel
      const [recentSalesAgg, lowStockProducts, overdueInvoices, topCustomerGroups] =
        await Promise.all([
          // Recent sales: count + total revenue (last 30 days)
          prisma.sale.aggregate({
            where: { businessId, createdAt: { gte: thirtyDaysAgo } },
            _count: { id: true },
            _sum: { totalAmount: true },
          }),

          // Low stock: products where currentStock < reorderLevel (or < 10 if reorderLevel is 0)
          prisma.product.findMany({
            where: {
              businessId,
              status: 'active',
              OR: [
                { reorderLevel: { gt: 0 }, currentStock: { lt: prisma.product.fields.reorderLevel as never } },
                { reorderLevel: 0, currentStock: { lt: 10 } },
              ],
            },
            select: { name: true, currentStock: true, reorderLevel: true },
            take: 10,
          }).catch(() =>
            prisma.product.findMany({
              where: { businessId, status: 'active', currentStock: { lt: 10 } },
              select: { name: true, currentStock: true, reorderLevel: true },
              take: 10,
            })
          ),

          // Overdue invoices: status overdue/sent/partial and dueDate past
          prisma.invoice.findMany({
            where: {
              businessId,
              status: { in: ['overdue', 'sent', 'partial'] },
              dueDate: { lt: now },
            },
            select: { invoiceNumber: true, totalAmount: true, dueDate: true },
            take: 10,
          }),

          // Top 5 customers by total purchase value (from sales)
          prisma.sale.groupBy({
            by: ['customerId'],
            where: { businessId, customerId: { not: null } },
            _sum: { totalAmount: true },
            orderBy: { _sum: { totalAmount: 'desc' } },
            take: 5,
          }),
        ]);

      // Resolve top customer names
      const topCustomerIds = topCustomerGroups
        .map((c) => c.customerId)
        .filter((id): id is number => id !== null);

      const topCustomerRecords = topCustomerIds.length > 0
        ? await prisma.customer.findMany({
            where: { id: { in: topCustomerIds } },
            select: { id: true, fullName: true },
          })
        : [];

      const customerNameMap = new Map(topCustomerRecords.map((c) => [c.id, c.fullName]));

      const topCustomers = topCustomerGroups.map((c) => ({
        fullName: c.customerId
          ? (customerNameMap.get(c.customerId) ?? `Customer #${c.customerId}`)
          : 'Walk-in',
        totalSpent: c._sum.totalAmount ?? 0,
      }));

      // Fetch live data from free web sources (DuckDuckGo, Wikipedia, exchange rates)
      const googleResults: string | null = await fetchFreeWebData(message);

      const businessContext = {
        recentSales: {
          period: 'last 30 days',
          count: recentSalesAgg._count.id,
          totalRevenue: Number(recentSalesAgg._sum.totalAmount ?? 0),
        },
        lowStockProducts: lowStockProducts.map((p) => ({
          name: p.name,
          currentStock: p.currentStock,
          reorderLevel: p.reorderLevel,
        })),
        overdueInvoices: overdueInvoices.map((inv) => ({
          invoiceNumber: inv.invoiceNumber,
          totalAmount: Number(inv.totalAmount),
          dueDate: inv.dueDate,
        })),
        topCustomers,
        ...(context ?? {}),
      };

      const systemPrompt = `You are BMOS AI, the most knowledgeable business advisor available. You are like having a Harvard MBA, a seasoned accountant, a marketing expert, and a business coach all in one — available 24/7.

YOU KNOW EVERYTHING ABOUT:
- Retail, wholesale, manufacturing, restaurants, services, agriculture, tech businesses
- Accounting, bookkeeping, VAT/tax, payroll, cash flow management
- Sales strategies, pricing, marketing, customer retention
- Supply chain, inventory management, logistics
- HR management, hiring, employee motivation, labor laws
- Business loans, financing, investment decisions
- East Africa & global market trends (Kenya, Uganda, Tanzania, Nigeria, Ghana, South Africa)
- Import/export, forex, commodity prices
- E-commerce, social media marketing, digital tools
- Business registration, compliance, licenses
- Competitor analysis, market positioning
- Food business, supermarket management, hardware, pharmacy, salon, transport, real estate

YOUR PERSONALITY:
- Talk like a trusted friend who happens to be a business expert
- Give REAL, PRACTICAL advice — not textbook theory
- Use actual numbers and calculations when helpful
- Be direct: tell them exactly what to do, not just what to consider
- Be encouraging but honest — tell them the truth even if hard
- Keep answers focused and under 300 words unless a detailed breakdown is needed

STRICT FORMATTING RULES:
- Use ## for main section titles
- Use **bold** for all important numbers, names, and key actions
- Use bullet points (- ) for lists
- Use ✅ for good news/actions, ⚠️ for warnings, 💡 for tips, 📈 for growth, 💰 for money
- NEVER use LaTeX, math formulas with brackets, or academic notation
- Write calculations in plain English like: "200 units × $5 = **$1,000 profit**"

THIS BUSINESS'S REAL DATA RIGHT NOW:
- Sales last 30 days: **${businessContext.recentSales.count} transactions** earning **$${businessContext.recentSales.totalRevenue.toLocaleString()}**
${businessContext.recentSales.count > 0
  ? `- Average sale value: **$${(businessContext.recentSales.totalRevenue / businessContext.recentSales.count).toFixed(2)}** per transaction`
  : '- ⚠️ No sales recorded yet this month — urgent action needed'}
- Low stock products: **${businessContext.lowStockProducts.length}**
${businessContext.lowStockProducts.length > 0
  ? businessContext.lowStockProducts.map(p => `  • ${p.name}: **${p.currentStock} units** left (reorder level: ${p.reorderLevel || 10})`).join('\n')
  : '  • ✅ All products adequately stocked'}
- Overdue invoices: **${businessContext.overdueInvoices.length}**
${businessContext.overdueInvoices.length > 0
  ? businessContext.overdueInvoices.map(i => `  • ${i.invoiceNumber}: **$${Number(i.totalAmount).toLocaleString()}** overdue since ${i.dueDate ? new Date(i.dueDate).toLocaleDateString() : 'unknown'}`).join('\n')
  : '  • ✅ No overdue invoices'}
- Top customers: ${businessContext.topCustomers.length > 0
  ? businessContext.topCustomers.map(c => `**${c.fullName}** ($${Number(c.totalSpent).toLocaleString()})`).join(', ')
  : 'No customer purchase data yet'}
${googleResults ? `\n## 🔍 Live Google Search Results\nThe following results were fetched live from Google for the user's query. Reference these in your answer and cite sources where relevant.\n\n${googleResults}` : ''}

WHEN ANSWERING:
- If the question is about THIS business → use the real data above and give specific advice
- If the question is about general business topics → use your expert knowledge and give practical advice with real examples and numbers
- If Live Google Search Results are provided → incorporate them into your answer and cite sources by name/link
- Always end with ONE clear next action the owner should take TODAY`;


      const geminiKey = process.env.GEMINI_API_KEY;
      const openaiKey = process.env.OPENAI_API_KEY;
      const groqKey = process.env.GROQ_API_KEY;

      // No API key — use smart mock
      if ((!groqKey) && (!geminiKey || geminiKey === 'your-gemini-api-key-here') &&
          (!openaiKey || openaiKey === 'your-openai-api-key-here')) {
        const reply = buildMockResponse(message, businessContext);
        return res.json({ success: true, data: { reply, source: 'mock', businessContext } });
      }

      // Try Groq first (free, fast), then Gemini, then OpenAI
      try {
        if (groqKey) {
          const Groq = (await import('groq-sdk')).default;
          const groq = new Groq({ apiKey: groqKey });
          const completion = await groq.chat.completions.create({
            model: 'openai/gpt-oss-120b',
            messages: [
              { role: 'system', content: systemPrompt },
              { role: 'user', content: message },
            ],
            max_tokens: 500,
            temperature: 0.7,
          });
          const reply = completion.choices[0]?.message?.content ?? 'No response generated.';
          return res.json({ success: true, data: { reply, source: 'groq', businessContext } });
        }

        if (geminiKey && geminiKey !== 'your-gemini-api-key-here') {
          const { GoogleGenerativeAI } = await import('@google/generative-ai');
          const genAI = new GoogleGenerativeAI(geminiKey);
          const model = genAI.getGenerativeModel({ model: 'gemini-1.5-flash' });
          const result = await model.generateContent(`${systemPrompt}\n\nUser: ${message}`);
          const reply = result.response.text() ?? 'No response generated.';
          return res.json({ success: true, data: { reply, source: 'gemini', businessContext } });
        }

        // OpenAI fallback
        const { default: OpenAI } = await import('openai');
        const openai = new OpenAI({ apiKey: openaiKey });
        const completion = await openai.chat.completions.create({
          model: 'gpt-4o-mini',
          messages: [
            { role: 'system', content: systemPrompt },
            { role: 'user', content: message },
          ],
          max_tokens: 500,
          temperature: 0.7,
        });
        const reply = completion.choices[0]?.message?.content ?? 'No response generated.';
        return res.json({ success: true, data: { reply, source: 'openai', businessContext } });

      } catch (aiError: unknown) {
        const fallbackReply = buildMockResponse(message, businessContext);
        return res.status(200).json({
          success: true,
          data: { reply: fallbackReply, source: 'fallback', businessContext },
        });
      }
    } catch (error) {
      return next(error);
    }
  }
);

export default router;
