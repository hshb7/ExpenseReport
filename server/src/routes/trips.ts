import { Router, Request, Response } from 'express';
import { v4 as uuidv4 } from 'uuid';
import db from '../db/connection';
import { config } from '../config';

const router = Router();

// List all trips
router.get('/', (_req: Request, res: Response) => {
  const trips = db.prepare(`
    SELECT t.*,
      (SELECT COUNT(*) FROM expenses WHERE trip_id = t.id) as expense_count,
      (SELECT COALESCE(SUM(amount), 0) FROM expenses WHERE trip_id = t.id) as total_amount
    FROM trips t
    ORDER BY t.created_at DESC
  `).all();
  res.json(trips);
});

// Get single trip
router.get('/:id', (req: Request, res: Response) => {
  const trip = db.prepare(`
    SELECT t.*,
      (SELECT COUNT(*) FROM expenses WHERE trip_id = t.id) as expense_count,
      (SELECT COALESCE(SUM(amount), 0) FROM expenses WHERE trip_id = t.id) as total_amount
    FROM trips t WHERE t.id = ?
  `).get(req.params.id);

  if (!trip) return res.status(404).json({ error: 'Trip not found' });
  res.json(trip);
});

// Create trip
router.post('/', (req: Request, res: Response) => {
  const id = uuidv4();
  const {
    name,
    purpose = '',
    travel_date_from = null,
    travel_date_to = null,
    hr_email = config.hrEmail,
  } = req.body;

  if (!name) return res.status(400).json({ error: 'Name is required' });

  db.prepare(`
    INSERT INTO trips (id, name, purpose, employee_name, department, position, manager, travel_date_from, travel_date_to, hr_email)
    VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
  `).run(
    id, name, purpose,
    config.employee.name, config.employee.department,
    config.employee.position, config.employee.manager,
    travel_date_from, travel_date_to, hr_email
  );

  const trip = db.prepare('SELECT * FROM trips WHERE id = ?').get(id);
  res.status(201).json(trip);
});

// Update trip
router.put('/:id', (req: Request, res: Response) => {
  const { name, purpose, travel_date_from, travel_date_to, hr_email,
    employee_name, department, position, manager } = req.body;

  const existing = db.prepare('SELECT * FROM trips WHERE id = ?').get(req.params.id);
  if (!existing) return res.status(404).json({ error: 'Trip not found' });

  db.prepare(`
    UPDATE trips SET
      name = COALESCE(?, name),
      purpose = COALESCE(?, purpose),
      travel_date_from = COALESCE(?, travel_date_from),
      travel_date_to = COALESCE(?, travel_date_to),
      hr_email = COALESCE(?, hr_email),
      employee_name = COALESCE(?, employee_name),
      department = COALESCE(?, department),
      position = COALESCE(?, position),
      manager = COALESCE(?, manager)
    WHERE id = ?
  `).run(name, purpose, travel_date_from, travel_date_to, hr_email,
    employee_name, department, position, manager, req.params.id);

  const updated = db.prepare('SELECT * FROM trips WHERE id = ?').get(req.params.id);
  res.json(updated);
});

// Delete trip
router.delete('/:id', (req: Request, res: Response) => {
  const existing = db.prepare('SELECT * FROM trips WHERE id = ?').get(req.params.id);
  if (!existing) return res.status(404).json({ error: 'Trip not found' });

  db.prepare('DELETE FROM trips WHERE id = ?').run(req.params.id);
  res.json({ success: true });
});

export default router;
