function closeMessageChannelsByIds(db, channelIds = []) {
  const uniqueIds = Array.from(new Set((channelIds || []).filter(Boolean)));
  if (uniqueIds.length === 0) return;

  for (const channelId of uniqueIds) {
    db.prepare("DELETE FROM channel_unread_hidden WHERE channel_id = ?").run(channelId);
    db.prepare("DELETE FROM messages WHERE channel_id = ?").run(channelId);
    db.prepare("DELETE FROM message_channels WHERE id = ?").run(channelId);
  }
}

function closeMessageChannelsForTransactionIds(db, transactionIds = []) {
  const uniqueIds = Array.from(new Set((transactionIds || []).filter(Boolean)));
  if (uniqueIds.length === 0) return;

  for (const txnId of uniqueIds) {
    const channels = db.prepare("SELECT id FROM message_channels WHERE transaction_id = ?").all(txnId);
    closeMessageChannelsByIds(db, channels.map((c) => c.id));
  }
}

function closeMessageChannelsForListingId(db, listingId) {
  if (!listingId) return;
  const channels = db.prepare("SELECT id FROM message_channels WHERE listing_id = ?").all(listingId);
  closeMessageChannelsByIds(db, channels.map((c) => c.id));
}

module.exports = {
  closeMessageChannelsByIds,
  closeMessageChannelsForTransactionIds,
  closeMessageChannelsForListingId,
};

