const mongoose = require('mongoose');
const { Schema } = mongoose;

const userSchema = new Schema({
  username: { type: String, required: true, unique: true },
  password: { type: String, required: true },
  role: { type: String, enum: ['donor', 'receiver'], required: true },
  donations: [{ type: Schema.Types.ObjectId, ref: 'Donation' }],
  claimedFoods: [{ type: Schema.Types.ObjectId, ref: 'Donation' }]
}, { timestamps: true });

module.exports = mongoose.model('User', userSchema);
