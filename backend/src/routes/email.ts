import { Router } from 'express';
import { requireAuth, requireAdmin } from '../middleware/auth';
import { emailService } from '../services/emailService';

const router = Router();

// Admin: send promotional email blast (Phase 4/6 integration point)
router.post('/promotional', requireAuth, requireAdmin, async (req, res) => {
  // Placeholder for bulk promotional email sending
  res.json({ success: true, message: 'Promotional email queued (integration pending)' });
});

export default router;
