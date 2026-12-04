const bcrypt = require('bcryptjs');
const jwt = require('jsonwebtoken');
const env = require('../config/env');
const userModel = require('../models/userModel');
const { AppError } = require('../middleware/errorHandler');
const { isValidEmail } = require('../middleware/validate');

function signToken(user) {
  return jwt.sign(
    {
      sub: user.id,
      email: user.email,
      role: user.role,
      name: user.name,
    },
    env.jwtSecret,
    { expiresIn: env.jwtExpiresIn }
  );
}

async function register({ name, email, password, role = 'user' }) {
  if (!name || typeof name !== 'string' || !name.trim()) {
    throw new AppError(400, 'Name is required.');
  }
  if (!isValidEmail(email)) {
    throw new AppError(400, 'A valid email address is required.');
  }
  if (!password || typeof password !== 'string' || password.length < 6) {
    throw new AppError(400, 'Password must be at least 6 characters long.');
  }

  const normalizedRole = role ? String(role).trim().toLowerCase() : 'user';
  if (!['user', 'organiser'].includes(normalizedRole)) {
    throw new AppError(400, "Role must be either 'user' or 'organiser'.");
  }

  const existing = await userModel.findByEmail(email);
  if (existing) {
    throw new AppError(409, 'An account with this email already exists.');
  }

  const passwordHash = await bcrypt.hash(password, 10);
  const user = await userModel.create({
    name: name.trim(),
    email: email.trim().toLowerCase(),
    passwordHash,
    role: normalizedRole,
  });

  const token = signToken(user);
  return { user, token };
}

async function login({ email, password }) {
  if (!isValidEmail(email) || !password) {
    throw new AppError(400, 'Email and password are required.');
  }

  const userWithHash = await userModel.findByEmail(email);
  if (!userWithHash) {
    throw new AppError(401, 'Invalid email or password.');
  }

  const matches = await bcrypt.compare(password, userWithHash.password_hash);
  if (!matches) {
    throw new AppError(401, 'Invalid email or password.');
  }

  const user = {
    id: userWithHash.id,
    name: userWithHash.name,
    email: userWithHash.email,
    role: userWithHash.role,
    created_at: userWithHash.created_at,
  };

  const token = signToken(user);
  return { user, token };
}

module.exports = {
  register,
  login,
};
