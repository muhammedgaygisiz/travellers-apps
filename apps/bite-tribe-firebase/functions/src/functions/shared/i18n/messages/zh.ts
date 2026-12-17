import { NotificationMessages } from '../notification-messages';

/** Simplified Chinese copy. `你`; see `Gender-Neutral Address`. */
export const zh: NotificationMessages = {
  'common.someone': '有人',
  'emailVerification.subject': '验证你的BiteTribe邮箱地址',
  'emailVerification.body':
    '请验证你的邮箱地址，以保障BiteTribe账号的安全，并接收重要的账号消息。',
  'emailVerification.linkLabel': '验证邮箱地址',
  'visitSummary.subject': '你在{{restaurant}}的用餐记录',
  'visitSummary.heading': '你点的菜品',
  'visitSummary.intro': '这是你{{date}}在{{restaurant}}用餐的概要。',
  'visitSummary.total': '合计',
  'visitSummary.settled': '餐厅已将此单标记为已付款。',
  'visitSummary.unsettled': '餐厅尚未记录此次用餐的付款。',
  'visitSummary.footnote': '这是点单概要，不是收据。收据由餐厅提供。',
  'visitReminder.title': '好吃吗？',
  'visitReminder.body': '把昨晚的菜品发成一个Bite吧。拍照、评分，搞定。',
  'newBite.title': '新Bite',
  'newBite.body': '{{author}}刚刚发布了一个新Bite',
  'newBite.bodyWithName': '{{author}}刚刚发布了一个新Bite：{{bite}}',
  'newFollower.title': '新粉丝！',
  'newFollower.body': '{{follower}}关注了你。',
  'followRequest.title': '新的关注请求',
  'followRequest.body': '{{requester}}请求关注你。',
  'followRequestAccepted.title': '关注请求已被接受',
  'followRequestAccepted.body': '{{owner}}接受了你的关注请求。',
  'restaurantFollower.title': '新关注者',
  'restaurantFollower.body': '{{restaurant}} 有了新的关注者。',
  'dietaryLabelDisputed.title': '有食客对饮食标签提出异议',
  'dietaryLabelDisputed.body':
    '有食客对 {{restaurant}} 的 {{dish}} 的饮食标签提出异议。',
  'dietaryLabelRemoved.title': '饮食标签已移除',
  'dietaryLabelRemoved.body':
    '根据食客的反馈，{{restaurant}} 的 {{dish}} 的饮食标签已被移除。',
  'biteDietaryLabelDisputed.title': '食客对你的 Bite 标签有异议',
  'biteDietaryLabelDisputed.body':
    '食客对你的 Bite {{dish}} 的饮食标签有异议。你可以保留或移除它。',
  'biteTagged.title': '你在一个 Bite 中被标记了',
  'biteTagged.body': '{{creator}}在 Bite 中标记了你：{{bite}}',
  'newLike.title': '你的Bite收到了点赞！',
  'newLike.body': '{{liker}}赞了你的Bite“{{bite}}”。',
  'newReview.title': '你的Bite有了新评价！',
  'newReview.body': '{{reviewer}}评价了你的Bite“{{bite}}”。',
  'newReviewReply.title': '评价有新回复',
  'newReviewReply.body': '{{replier}}回复了“{{bite}}”的一条评价。',
  'biteContentRefused.title': '你的Bite未通过内容审核',
  'biteContentRefused.bodyReverted':
    '你的修改违反了社区准则，已恢复为之前的文字。',
  'biteContentRefused.bodyDeleted':
    '你的新Bite违反了社区准则，已被移除。你可以换一段文字重新发布。',
  'weeklyBites.title': '🍽️ 本周的Bite来啦 🤩',
  'weeklyBites.bodyOne': '上周BiteTribe上分享了1个新Bite',
  'weeklyBites.bodyMany': '上周BiteTribe上分享了{{count}}个新Bite',
  'yearRecap.title': '你的{{year}}年Bites已准备好',
  'yearRecap.body': '看看你吃了什么，在哪里吃的',
  'leaderboard.title': '排行榜动态',
  'leaderboard.enteredTop': '你以第{{rank}}名进入了排行榜前{{limit}}名！🎉',
  'leaderboard.droppedOut': '你跌出了排行榜前{{limit}}名。',
  'leaderboard.climbed': '你在排行榜上升到了第{{rank}}名！🎉',
  'leaderboard.dropped': '你在排行榜上降到了第{{rank}}名。',
  'leaderboard.mostLikedEnteredTop':
    '你的 Bite {{dish}} 以第 {{rank}} 名进入最受喜爱前 {{limit}} 名！🎉',
  'leaderboard.mostLikedDroppedOut':
    '你的 Bite {{dish}} 跌出了最受喜爱前 {{limit}} 名。',
  'leaderboard.mostLikedClimbed':
    '你的 Bite {{dish}} 在最受喜爱榜上升至第 {{rank}} 名！🎉',
  'leaderboard.mostLikedDropped':
    '你的 Bite {{dish}} 在最受喜爱榜下降至第 {{rank}} 名。',
  'weeklyAward.title': '🏆 本周结果',
  'weeklyAward.bodyMostBites': '恭喜，你本周在排行榜上排名第 {{place}}！',
  'weeklyAward.bodyMostLiked':
    '恭喜，你的 Bite 本周在最受喜爱榜上排名第 {{place}}！',
  'countryBadge.title': '🎉 新的国家徽章！',
  'countryBadge.body': '恭喜！你刚刚解锁了{{country}}的徽章',
  'countryBadge.followerTitle': '🌍 新的国家徽章',
  'countryBadge.followerBody': '{{user}}刚刚解锁了{{country}}的徽章',
  'newTableOrder.title': '🔔 新订单',
  'newTableOrder.body': '{{table}}号桌刚刚下单。',
  'newTableOrder.bodyWithoutTable': '有一桌刚刚下单。',
  'newVersion.title': '🚀 有新版本可用',
  'newVersion.bodyIos':
    'App Store上已有新版BiteTribe。立即更新，体验最新功能。',
  'newVersion.bodyAndroid':
    'Google Play上已有新版BiteTribe。立即更新，体验最新功能。',
  'newUserFollowUp.emailSubject': '为你精选的菜品和美食达人',
  'newUserFollowUp.emailIntro':
    '欢迎来到BiteTribe！这里有一些值得一试的菜品，和一些值得关注的美食达人。',
  'newUserFollowUp.bitesHeading': '值得一试的菜品',
  'newUserFollowUp.peopleHeading': '值得关注的美食达人',
  'newUserFollowUp.openBite': '打开Bite',
  'newUserFollowUp.openProfile': '查看个人主页',
  'newUserFollowUp.footer': '你刚加入BiteTribe，所以会收到这封邮件，仅此一次。',
  'newUserFollowUp.unsubscribeLabel': '退订BiteTribe邮件',
  'newUserWeekFollowUp.emailSubject': '本周BiteTribe上的新鲜事',
  'newUserWeekFollowUp.emailIntro':
    '你加入BiteTribe已经一周了。这里有一些值得一看的新Bite。',
  'newUserWeekFollowUp.followingHeading': '你关注的人发布的新内容',
  'newUserWeekFollowUp.moreHeading': '更多值得一试的菜品',
  'newUserWeekFollowUp.footer':
    '这封邮件在你加入BiteTribe一周后发送，仅此一次。',
  'newUserMonthFollowUp.emailSubject': '你本月在BiteTribe上错过的内容',
  'newUserMonthFollowUp.emailIntro':
    '你加入BiteTribe已经一个月了。这里有过去几周里一些值得一看的Bite。',
  'newUserMonthFollowUp.followingHeading': '本月你关注的人发布的内容',
  'newUserMonthFollowUp.moreHeading': '更多值得一试的菜品',
  'newUserMonthFollowUp.footer':
    '这封邮件在你加入BiteTribe一个月后发送，仅此一次。',
  'emailUnsubscribe.title': '退订BiteTribe邮件',
  'emailUnsubscribe.confirm':
    'BiteTribe将不再向你发送此类邮件。验证邮件等账号邮件仍会照常发送。',
  'emailUnsubscribe.button': '退订',
  'emailUnsubscribe.done': '你已退订。BiteTribe不会再向你发送此类邮件。',
  'emailUnsubscribe.invalid': '此退订链接已失效。',
};
