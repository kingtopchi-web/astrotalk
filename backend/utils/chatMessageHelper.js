const mongoose = require('mongoose');
const Conversation = require('../models/Conversation');
const Message = require('../models/Message');
const User = require('../models/User');
const Expert = require('../models/Expert');
const { sendNotification } = require('./notificationDispatcher');

/**
 * Determine recipient delivery/read status using active Socket.IO rooms.
 */
function resolveRecipientMessageStatus(io, conversationId, recipientIdStr) {
  if (!io || !recipientIdStr) return 'SENT';
  const recipientSockets = io.sockets.adapter.rooms.get(`user_${recipientIdStr}`);
  if (!recipientSockets || recipientSockets.size === 0) return 'SENT';

  const conversationSockets = io.sockets.adapter.rooms.get(`conversation_${conversationId}`);
  if (conversationSockets) {
    for (const socketId of recipientSockets) {
      if (conversationSockets.has(socketId)) {
        return 'READ';
      }
    }
  }
  return 'DELIVERED';
}

/**
 * Compute unread message counts grouped by conversationId for a given user/expert ID.
 */
async function getUnreadCountsMapForUser(userId, conversationIds = null) {
  const userObjId = new mongoose.Types.ObjectId(userId);
  let targetConvIds = conversationIds;

  if (!targetConvIds) {
    const convDocs = await Conversation.find({ 'participants.participantId': userObjId })
      .select('_id')
      .lean();
    targetConvIds = convDocs.map((c) => c._id);
  }

  if (!targetConvIds.length) {
    return { byConversation: {}, totalUnread: 0 };
  }

  const grouped = await Message.aggregate([
    {
      $match: {
        conversationId: { $in: targetConvIds },
        sender: { $ne: userObjId },
        status: { $ne: 'READ' },
      },
    },
    {
      $group: {
        _id: '$conversationId',
        count: { $sum: 1 },
      },
    },
  ]);

  const byConversation = {};
  let totalUnread = 0;
  for (const row of grouped) {
    const cid = row._id.toString();
    byConversation[cid] = row.count;
    totalUnread += row.count;
  }

  return { byConversation, totalUnread };
}

/**
 * Fetch unread summary (total count + unread conversation previews) for a User or Expert.
 */
async function getUserUnreadSummary(userId) {
  const userIdStr = userId.toString();
  const conversations = await Conversation.find({
    'participants.participantId': userId,
  })
    .populate('participants.participantId', 'name profileImage')
    .sort({ lastMessageAt: -1 })
    .lean();

  const convIds = conversations.map((c) => c._id);
  const { byConversation, totalUnread } = await getUnreadCountsMapForUser(userId, convIds);

  const unreadConversations = conversations
    .filter((c) => (byConversation[c._id.toString()] || 0) > 0)
    .map((c) => {
      const otherPart = c.participants?.find(
        (p) => p.participantId?._id?.toString() !== userIdStr
      );
      return {
        conversationId: c._id.toString(),
        unreadCount: byConversation[c._id.toString()] || 0,
        lastMessage: c.lastMessage || '',
        lastMessageAt: c.lastMessageAt,
        sender: {
          _id: otherPart?.participantId?._id?.toString() || '',
          name: otherPart?.participantId?.name || (otherPart?.participantModel === 'Expert' ? 'Expert' : 'Client'),
          profileImage: otherPart?.participantId?.profileImage || '',
          role: otherPart?.participantModel === 'Expert' ? 'EXPERT' : 'USER',
        },
      };
    });

  return {
    totalUnread,
    unreadByConversation: byConversation,
    unreadConversations,
  };
}

/**
 * Mark all incoming messages in a conversation as READ and broadcast updated unread totals.
 */
async function markConversationAsRead({ conversationId, readerId, io }) {
  const readerIdStr = readerId.toString();
  const result = await Message.updateMany(
    { conversationId, sender: { $ne: readerId }, status: { $ne: 'READ' } },
    { $set: { status: 'READ' } }
  );

  await Conversation.findByIdAndUpdate(conversationId, {
    $set: { [`unreadCounts.${readerIdStr}`]: 0 },
  }).catch(() => {});

  const { totalUnread } = await getUnreadCountsMapForUser(readerId);

  if (io) {
    if (result.modifiedCount > 0) {
      io.to(`conversation_${conversationId}`).emit('messages_read', {
        conversationId: conversationId.toString(),
        readBy: readerIdStr,
      });
    }
    io.to(`user_${readerIdStr}`).emit('chat_unread_updated', {
      conversationId: conversationId.toString(),
      unreadCount: 0,
      totalUnread,
    });
  }

  return { modifiedCount: result.modifiedCount, totalUnread };
}

/**
 * Resolve basic sender profile for live WhatsApp-style incoming message popups.
 */
async function resolveSenderInfo(senderId, senderModel) {
  try {
    if (senderModel === 'Expert') {
      const exp = await Expert.findById(senderId).select('name profileImage').lean();
      if (exp) {
        return { _id: senderId.toString(), name: exp.name || 'Expert', profileImage: exp.profileImage || '', role: 'EXPERT' };
      }
    } else if (senderModel === 'User') {
      const usr = await User.findById(senderId).select('name profileImage').lean();
      if (usr) {
        return { _id: senderId.toString(), name: usr.name || 'Client', profileImage: usr.profileImage || '', role: 'USER' };
      }
    }
  } catch (e) {}
  return {
    _id: senderId.toString(),
    name: senderModel === 'Expert' ? 'Your Expert' : 'Client',
    profileImage: '',
    role: senderModel === 'Expert' ? 'EXPERT' : 'USER',
  };
}

/**
 * Persist a chat message, sync unread counts, and emit real-time events to conversation + user rooms.
 */
async function persistAndDispatchChatMessage({
  io,
  conversation,
  senderId,
  senderModel,
  text,
  fileUrl = null,
  messageType = 'text',
}) {
  const conversationIdStr = conversation._id.toString();
  const senderIdStr = senderId.toString();
  const recipient = conversation.participants.find(
    (p) => p.participantId && p.participantId.toString() !== senderIdStr
  );
  const recipientIdStr = recipient ? recipient.participantId.toString() : null;

  const status = recipientIdStr
    ? resolveRecipientMessageStatus(io, conversationIdStr, recipientIdStr)
    : 'SENT';

  const message = new Message({
    conversationId: conversation._id,
    sender: senderId,
    senderModel: senderModel || 'User',
    text,
    fileUrl,
    messageType: fileUrl ? 'file' : (messageType || 'text'),
    status,
  });
  await message.save();

  const lastMessagePreview = text || 'File attached';
  const now = new Date();

  let recipientConvUnread = 0;
  let recipientTotalUnread = 0;

  if (recipientIdStr) {
    // Also mark sender's unread messages from recipient as read when sender replies
    await Message.updateMany(
      { conversationId: conversation._id, sender: recipient.participantId, status: { $ne: 'READ' } },
      { $set: { status: 'READ' } }
    ).catch(() => {});

    const updateDoc = {
      $set: {
        lastMessage: lastMessagePreview,
        lastMessageAt: now,
        [`unreadCounts.${senderIdStr}`]: 0,
      },
    };
    if (status === 'READ') {
      updateDoc.$set[`unreadCounts.${recipientIdStr}`] = 0;
    }

    await Conversation.findByIdAndUpdate(conversation._id, updateDoc);

    const { byConversation, totalUnread } = await getUnreadCountsMapForUser(recipient.participantId);
    recipientConvUnread = byConversation[conversationIdStr] || 0;
    recipientTotalUnread = totalUnread;

    if (status !== 'READ') {
      await Conversation.findByIdAndUpdate(conversation._id, {
        $set: { [`unreadCounts.${recipientIdStr}`]: recipientConvUnread },
      }).catch(() => {});
    }
  } else {
    await Conversation.findByIdAndUpdate(conversation._id, {
      $set: { lastMessage: lastMessagePreview, lastMessageAt: now },
    });
  }

  const senderInfo = await resolveSenderInfo(senderId, senderModel);
  const messagePlain = message.toObject ? message.toObject() : message;

  if (io) {
    io.to(`conversation_${conversationIdStr}`).emit('receive_message', messagePlain);

    if (recipientIdStr) {
      const { totalUnread: senderTotalUnread } = await getUnreadCountsMapForUser(senderId);

      io.to(`user_${senderIdStr}`).emit('chat_unread_updated', {
        conversationId: conversationIdStr,
        unreadCount: 0,
        totalUnread: senderTotalUnread,
        lastMessage: lastMessagePreview,
        lastMessageAt: now,
      });

      io.to(`user_${recipientIdStr}`).emit('chat_unread_updated', {
        conversationId: conversationIdStr,
        unreadCount: recipientConvUnread,
        totalUnread: recipientTotalUnread,
        lastMessage: lastMessagePreview,
        lastMessageAt: now,
      });

      if (status !== 'READ') {
        io.to(`user_${recipientIdStr}`).emit('incoming_chat_message', {
          message: messagePlain,
          conversationId: conversationIdStr,
          unreadCount: recipientConvUnread,
          totalUnread: recipientTotalUnread,
          sender: senderInfo,
        });
      }

      const isFromExpert = senderModel === 'Expert';
      await sendNotification(
        {
          recipient: recipient.participantId,
          recipientRole: recipient.participantModel === 'Expert' ? 'EXPERT' : 'USER',
          recipientModel: recipient.participantModel || 'User',
          title: isFromExpert ? `New message from ${senderInfo.name}` : `New message from ${senderInfo.name}`,
          message: `${senderInfo.name}: "${text ? text.slice(0, 60) + (text.length > 60 ? '...' : '') : 'File attached'}"`,
          actionText: 'Open chat',
          link: recipient.participantModel === 'Expert' ? `/expert/messages?conversationId=${conversationIdStr}` : `/messages?conversationId=${conversationIdStr}`,
          type: 'chat_message',
          badge: recipientConvUnread > 1 ? `${recipientConvUnread} New` : 'New',
        },
        io
      );
    }
  }

  return { message: messagePlain, senderInfo, recipientConvUnread, recipientTotalUnread };
}

module.exports = {
  resolveRecipientMessageStatus,
  getUnreadCountsMapForUser,
  getUserUnreadSummary,
  markConversationAsRead,
  persistAndDispatchChatMessage,
};
