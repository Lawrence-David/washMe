import { Request, Response } from 'express';
import mongoose from 'mongoose';
import { Customer, Order } from '../models';
import { containsRegex } from '../utils/search';

// GET /customers?page=1&limit=20&q=juan  (q matches name, phone or email)
// Paged and sorted by name. Each customer comes with orderCount, counted by the database.
export const getCustomers = async (_req: Request, res: Response) => {
  const { page, limit, q } = res.locals.query;
  // mongoose.trusted: the operators are built here, so sanitizeFilter may let them through
  const rx = q ? mongoose.trusted({ $regex: containsRegex(q) }) : null;
  const filter = rx ? { $or: [{ name: rx }, { phone: rx }, { email: rx }] } : {};

  const [total, customers] = await Promise.all([
    Customer.countDocuments(filter),
    Customer.find(filter)
      .collation({ locale: 'en', strength: 2 }) // A-Z ignoring upper/lower case
      .sort({ name: 1, _id: 1 })
      .skip((page - 1) * limit)
      .limit(limit),
  ]);
  const counts = await Order.aggregate<{ _id: unknown; n: number }>([
    { $match: { customerId: { $in: customers.map((c) => c._id) } } },
    { $group: { _id: '$customerId', n: { $sum: 1 } } },
  ]);
  const byId = new Map(counts.map((c) => [String(c._id), c.n]));
  res.json({
    items: customers.map((c) => ({ ...c.toJSON(), orderCount: byId.get(c.id) ?? 0 })),
    total,
    page,
    limit,
    pages: Math.max(1, Math.ceil(total / limit)),
  });
};

export const getCustomer = async (req: Request, res: Response) => {
  const customer = await Customer.findById(req.params.id);
  if (!customer) return res.status(404).json({ error: 'Not found' });
  res.json(customer);
};

export const createCustomer = async (req: Request, res: Response) => {
  const { name, phone, email } = req.body; // already validated by middleware
  res.status(201).json(await Customer.create({ name, phone, email }));
};

export const updateCustomer = async (req: Request, res: Response) => {
  const { name, phone, email } = req.body; // already validated by middleware
  const customer = await Customer.findByIdAndUpdate(
    req.params.id,
    { name, phone, email },
    { new: true, runValidators: true },
  );
  if (!customer) return res.status(404).json({ error: 'Not found' });
  res.json(customer);
};

export const deleteCustomer = async (req: Request, res: Response) => {
  if (await Order.exists({ customerId: req.params.id })) {
    return res.status(409).json({ error: 'This customer has orders, so they are kept for your records.' });
  }
  const customer = await Customer.findByIdAndDelete(req.params.id);
  if (!customer) return res.status(404).json({ error: 'Not found' });
  res.json({ success: true });
};
