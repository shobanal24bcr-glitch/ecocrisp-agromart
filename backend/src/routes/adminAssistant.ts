import { Router } from 'express';
import multer from 'multer';
import { requireAuth, requireAdmin, AuthRequest } from '../middleware/auth';
import {
  isAiConfigured, routeAdminCommand, confirmPendingAction,
  extractProductsFromText, extractProductsFromImage,
} from '../services/adminAiService';
import { extractTextFromFile, isSupportedFile, isImageFile } from '../services/fileExtractionService';
import * as actions from '../services/adminActionsService';
import * as exportService from '../services/exportService';
import { AiAssistantLog } from '../models/AiAssistantLog';

const router = Router();

// Every route here is admin-only.
router.use(requireAuth, requireAdmin);

const MAX_FILE_SIZE = 15 * 1024 * 1024; // 15MB per file
const upload = multer({
  storage: multer.memoryStorage(),
  limits: { fileSize: MAX_FILE_SIZE, files: 30 },
});

// ── File exports (real downloadable PDF/Excel) ─────────────────────────────

router.get('/export/invoice/:orderNumber', async (req: AuthRequest, res) => {
  try {
    const buffer = await exportService.generateInvoicePdf(req.params.orderNumber);
    res.setHeader('Content-Type', 'application/pdf');
    res.setHeader('Content-Disposition', `attachment; filename="invoice-${req.params.orderNumber}.pdf"`);
    res.send(buffer);
  } catch (err: any) {
    res.status(404).json({ success: false, message: err.message ?? 'Could not generate invoice.' });
  }
});

router.get('/export/sales-report', async (req: AuthRequest, res) => {
  try {
    const period = (req.query.period as string) || 'all';
    const month = req.query.month as string | undefined;
    const year = req.query.year ? Number(req.query.year) : undefined;
    const buffer = await exportService.generateSalesReportPdf({ period, month, year });
    const filename = `sales-report-${(month || period || 'summary').toLowerCase().replace(/[^a-z0-9]+/g, '-')}.pdf`;
    res.setHeader('Content-Type', 'application/pdf');
    res.setHeader('Content-Disposition', `attachment; filename="${filename}"`);
    res.send(buffer);
  } catch (err: any) {
    res.status(500).json({ success: false, message: err.message ?? 'Could not generate report.' });
  }
});

router.get('/export/products', async (req: AuthRequest, res) => {
  try {
    const buffer = await exportService.generateProductsExcel();
    res.setHeader('Content-Type', 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet');
    res.setHeader('Content-Disposition', 'attachment; filename="products-export.xlsx"');
    res.send(buffer);
  } catch (err: any) {
    res.status(500).json({ success: false, message: err.message ?? 'Could not generate export.' });
  }
});

router.get('/export/inventory', async (req: AuthRequest, res) => {
  try {
    const buffer = await exportService.generateInventoryExcel();
    res.setHeader('Content-Type', 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet');
    res.setHeader('Content-Disposition', 'attachment; filename="inventory-report.xlsx"');
    res.send(buffer);
  } catch (err: any) {
    res.status(500).json({ success: false, message: err.message ?? 'Could not generate export.' });
  }
});

router.get('/export/customers', async (req: AuthRequest, res) => {
  try {
    const buffer = await exportService.generateCustomersExcel();
    res.setHeader('Content-Type', 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet');
    res.setHeader('Content-Disposition', 'attachment; filename="customers-report.xlsx"');
    res.send(buffer);
  } catch (err: any) {
    res.status(500).json({ success: false, message: err.message ?? 'Could not generate export.' });
  }
});

// GET /api/admin/assistant/status
router.get('/status', (_req, res) => {
  res.json({ success: true, data: { available: isAiConfigured() } });
});

// POST /api/admin/assistant/message  { message, history? }
router.post('/message', async (req: AuthRequest, res) => {
  try {
    if (!isAiConfigured()) {
      return res.status(503).json({ success: false, message: 'The AI assistant is temporarily unavailable. Please try again later.' });
    }
    const { message, history } = req.body as { message?: string; history?: { role: 'user' | 'assistant'; text: string }[] };
    if (!message || !message.trim()) {
      return res.status(400).json({ success: false, message: 'Please type a command or question.' });
    }

    const result = await routeAdminCommand(req.userId!, message.trim(), Array.isArray(history) ? history : []);
    res.json({ success: true, data: result });
  } catch (err: any) {
    console.error('Admin assistant message error:', err.message);
    res.status(500).json({ success: false, message: "Sorry, I'm temporarily unavailable. Please try again in a few moments." });
  }
});

// POST /api/admin/assistant/confirm  { name, args }
router.post('/confirm', async (req: AuthRequest, res) => {
  try {
    if (!isAiConfigured()) {
      return res.status(503).json({ success: false, message: 'The AI assistant is temporarily unavailable.' });
    }
    const { name, args } = req.body as { name?: string; args?: Record<string, unknown> };
    if (!name) return res.status(400).json({ success: false, message: 'Missing action to confirm.' });

    const result = await confirmPendingAction(req.userId!, name, args ?? {});
    res.json({ success: true, data: result });
  } catch (err: any) {
    console.error('Admin assistant confirm error:', err.message);
    res.status(400).json({ success: false, message: err.message ?? 'Could not complete that action.' });
  }
});

// POST /api/admin/assistant/upload  (multipart/form-data: files[])
router.post('/upload', (req, res, next) => {
  upload.array('files', 30)(req, res, (err) => {
    if (err) {
      if (err.code === 'LIMIT_FILE_SIZE') return res.status(400).json({ success: false, message: 'One of the files is too large (max 15MB each).' });
      return res.status(400).json({ success: false, message: 'Could not process the uploaded files.' });
    }
    next();
  });
}, async (req: AuthRequest, res) => {
  try {
    if (!isAiConfigured()) {
      return res.status(503).json({ success: false, message: 'The AI assistant is temporarily unavailable.' });
    }
    const files = ((req as any).files ?? []) as Express.Multer.File[];
    if (files.length === 0) {
      return res.status(400).json({ success: false, message: 'Please attach at least one file.' });
    }

    const created: { name: string; slug: string }[] = [];
    const skipped: { name: string; reason: string }[] = [];
    const fileErrors: { file: string; error: string }[] = [];

    for (const file of files) {
      if (!isSupportedFile(file.mimetype)) {
        fileErrors.push({ file: file.originalname, error: 'Unsupported file type.' });
        continue;
      }

      try {
        let drafts: Partial<actions.ProductInput>[] = [];

        if (isImageFile(file.mimetype)) {
          drafts = await extractProductsFromImage(file.buffer.toString('base64'), file.mimetype);
        } else {
          const text = await extractTextFromFile(file.buffer, file.mimetype, file.originalname);
          drafts = await extractProductsFromText(text);
        }

        for (const draft of drafts) {
          if (!draft.name) continue;
          const result = await actions.createProduct(req.userId!, draft as actions.ProductInput);
          if (result.skipped) skipped.push({ name: draft.name, reason: 'Already exists' });
          else created.push({ name: result.product.name, slug: result.product.slug });
        }

        if (drafts.length === 0) {
          fileErrors.push({ file: file.originalname, error: 'No product data could be identified in this file.' });
        }
      } catch (err: any) {
        fileErrors.push({ file: file.originalname, error: err.message ?? 'Failed to process this file.' });
      }
    }

    if (created.length > 0) {
      await AiAssistantLog.create({
        admin: req.userId, actionType: 'bulk_upload',
        summary: `Bulk-uploaded ${files.length} file(s): created ${created.length}, skipped ${skipped.length} duplicate(s)`,
      });
    }

    res.json({ success: true, data: { created, skipped, fileErrors, filesProcessed: files.length } });
  } catch (err: any) {
    console.error('Admin assistant upload error:', err.message);
    res.status(500).json({ success: false, message: 'Something went wrong processing the upload. Please try again.' });
  }
});

// GET /api/admin/assistant/history
router.get('/history', async (req: AuthRequest, res) => {
  const logs = await actions.getHistory(req.userId!);
  res.json({ success: true, data: logs });
});

// POST /api/admin/assistant/undo  { logId }
router.post('/undo', async (req: AuthRequest, res) => {
  try {
    const { logId } = req.body as { logId?: string };
    if (!logId) return res.status(400).json({ success: false, message: 'Missing action to undo.' });
    const result = await actions.undoAction(req.userId!, logId);
    res.json({ success: true, data: result });
  } catch (err: any) {
    res.status(400).json({ success: false, message: err.message ?? 'Could not undo that action.' });
  }
});

export default router;
