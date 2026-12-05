import { Request, Response } from 'express';
import mongoose from 'mongoose';
import { Customer, Order } from '../models';
import { containsRegex, looksLikePhone, phoneContainsRegex, phoneDigits, samePhoneRegex } from '../utils/search';

// GET /customers?page=1&limit=20&q=juan  (q matches name, phone or email; phones ignore spaces/dashes)
// Paged and sorted by name. Each customer comes with orderCount, counted by the database.
export const getCustomers = async (_req: Request, res: Response) => {
  const { page, limit, q } = res.locals.query;
  // mongoose.trusted: the operators are built here, so sanitizeFilter may let them through
  const rx = q ? mongoose.trusted({ $regex: containsRegex(q) }) : null;
  const or: object[] = rx ? [{ name: rx }, { phone: rx }, { email: rx }] : [];
  if (q && looksLikePhone(q)) or.push({ phone: mongoose.trusted({ $regex: phoneContainsRegex(q) }) });
  const filter = or.length ? { $or: or } : {};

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

// Another customer with the same phone number (ignoring spaces and dashes), if any.
// Short numbers are skipped: they aren't enough to tell people apart.
async function samePhoneCustomer(phone: string, exceptId?: string) {
  if (phoneDigits(phone).length < 7) return null;
  return Customer.findOne({
    phone: mongoose.trusted({ $regex: samePhoneRegex(phone) }),
    ...(exceptId && { _id: mongoose.trusted({ $ne: exceptId }) }),
  }).select('name phone');
}

// The same person is easily added twice (e.g. "Juan Dela Cruz" and "Juan dela cruz"), which splits
// their order history. A phone number that's already in use is the best sign, so the save stops and
// asks. Family members can share a phone: sending allowSamePhone: true saves anyway.
const phoneInUse = (res: Response, existing: { id?: string; name: string; phone: string }) =>
  res.status(409).json({
    error: `${existing.name} already has the phone number ${existing.phone}.`,
    code: 'PHONE_IN_USE',
    customer: { id: existing.id, name: existing.name, phone: existing.phone },
  });

export const createCustomer = async (req: Request, res: Response) => {
  const { name, phone, email, allowSamePhone } = req.body; // already validated by middleware
  if (!allowSamePhone) {
    const existing = await samePhoneCustomer(phone);
    if (existing) return phoneInUse(res, existing);
  }
  res.status(201).json(await Customer.create({ name, phone, email }));
};

export const updateCustomer = async (req: Request, res: Response) => {
  const { name, phone, email, allowSamePhone } = req.body; // already validated by middleware
  const customer = await Customer.findById(req.params.id);
  if (!customer) return res.status(404).json({ error: 'Not found' });

  // Only a new phone number is checked: once a shared phone was accepted, fixing a typo
  // in the name shouldn't ask again
  if (!allowSamePhone && phoneDigits(phone) !== phoneDigits(customer.phone)) {
    const existing = await samePhoneCustomer(phone, customer.id);
    if (existing) return phoneInUse(res, existing);
  }
  customer.set({ name, phone, email });
  await customer.save();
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
