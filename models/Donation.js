const mongoose = require('mongoose');
const { Schema } = mongoose;

const donationSchema = new Schema({
  donorId: { type: Schema.Types.ObjectId, ref: 'User', required: true },
  donorName: { type: String, required: true },
  foodName: { type: String, required: true },
  location: String,
  quantity: { type: Number, default: 1 },
  price: { type: Number, default: 0 },
  shortDescription: String,
  imageUrl: String,
  status: { type: String, enum: ['available','claimed'], default: 'available' },
  postedTime: { type: Date, default: Date.now }
}, { timestamps: true });

donationSchema.method('toClient', function() {
  const obj = this.toObject();
  obj.id = obj._id;
  return obj;
});

module.exports = mongoose.model('Donation', donationSchema);
