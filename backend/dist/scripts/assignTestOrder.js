import mongoose from 'mongoose';
import '../models/User.js';
import Order from '../models/Order.js';
import User from '../models/User.js';
async function seed() {
    await mongoose.connect('mongodb://127.0.0.1:27017/ecocrisp_agromart');
    const agent = await User.findOne({ phone: '9842155670' });
    if (!agent) {
        console.log('Agent not found');
        process.exit(1);
    }
    const order = await Order.findOne({ orderNumber: 'VT-2026-01008' });
    if (order) {
        order.status = 'shipped';
        order.assignedAgent = agent._id;
        order.assignedAgentName = agent.name;
        order.assignedAgentPhone = agent.phone;
        await order.save();
        console.log(`Assigned VT-2026-01008 to ${agent.name} (OTP: ${order.deliveryOtp})`);
    }
    process.exit(0);
}
seed().catch(console.error);
