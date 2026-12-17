import { NotificationMessages } from '../notification-messages';

/** Thai copy. */
export const th: NotificationMessages = {
  'common.someone': 'ใครบางคน',
  'emailVerification.subject': 'ยืนยันที่อยู่อีเมล BiteTribe ของคุณ',
  'emailVerification.body':
    'โปรดยืนยันที่อยู่อีเมลของคุณ เพื่อให้บัญชี BiteTribe ของคุณปลอดภัยและคุณได้รับข้อความสำคัญเกี่ยวกับบัญชี',
  'emailVerification.linkLabel': 'ยืนยันที่อยู่อีเมล',
  'visitSummary.subject': 'การมาเยือน {{restaurant}} ของคุณ',
  'visitSummary.heading': 'สิ่งที่คุณสั่ง',
  'visitSummary.intro': 'นี่คือสรุปการมาเยือน {{restaurant}} ของคุณเมื่อ {{date}}',
  'visitSummary.total': 'ยอดรวม',
  'visitSummary.settled': 'ร้านอาหารทำเครื่องหมายว่าชำระแล้ว',
  'visitSummary.unsettled': 'ร้านอาหารไม่ได้บันทึกการชำระเงินสำหรับการมาเยือนครั้งนี้',
  'visitSummary.footnote':
    'นี่เป็นสรุปรายการที่สั่ง ไม่ใช่ใบเสร็จ ใบเสร็จของคุณออกโดยร้านอาหาร',
  'visitReminder.title': 'อร่อยไหม',
  'visitReminder.body': 'เปลี่ยนอาหารเมื่อคืนให้เป็น Bite รูป คะแนน เสร็จ',
  'newBite.title': 'Bite ใหม่',
  'newBite.body': '{{author}} เพิ่งสร้าง Bite ใหม่',
  'newBite.bodyWithName': '{{author}} เพิ่งสร้าง Bite ใหม่: {{bite}}',
  'newFollower.title': 'ผู้ติดตามใหม่!',
  'newFollower.body': '{{follower}} กำลังติดตามคุณแล้ว',
  'followRequest.title': 'คำขอติดตามใหม่',
  'followRequest.body': '{{requester}} ขอติดตามคุณ',
  'followRequestAccepted.title': 'คำขอติดตามได้รับการยอมรับแล้ว',
  'followRequestAccepted.body': '{{owner}} ยอมรับคำขอติดตามของคุณแล้ว',
  'restaurantFollower.title': 'ผู้ติดตามใหม่',
  'restaurantFollower.body': '{{restaurant}} มีผู้ติดตามใหม่',
  'dietaryLabelDisputed.title': 'ลูกค้าโต้แย้งป้ายอาหาร',
  'dietaryLabelDisputed.body': 'ลูกค้าโต้แย้งป้ายอาหารของ {{dish}} ที่ {{restaurant}}',
  'dietaryLabelRemoved.title': 'ลบป้ายอาหารแล้ว',
  'dietaryLabelRemoved.body':
    'ป้ายอาหารของ {{dish}} ที่ {{restaurant}} ถูกลบหลังจากลูกค้ารายงาน',
  'biteDietaryLabelDisputed.title': 'ลูกค้าโต้แย้งป้ายใน Bite ของคุณ',
  'biteDietaryLabelDisputed.body':
    'ลูกค้าโต้แย้งป้ายอาหารใน Bite {{dish}} ของคุณ เก็บไว้หรือลบออกก็ได้',
  'biteTagged.title': 'คุณถูกแท็กใน Bite',
  'biteTagged.body': '{{creator}} แท็กคุณใน Bite: {{bite}}',
  'newLike.title': 'มีคนถูกใจ Bite ของคุณ!',
  'newLike.body': '{{liker}} ถูกใจ Bite "{{bite}}" ของคุณ',
  'newReview.title': 'มีรีวิวใหม่ใน Bite ของคุณ!',
  'newReview.body': '{{reviewer}} รีวิว Bite "{{bite}}" ของคุณ',
  'newReviewReply.title': 'มีการตอบกลับรีวิวใหม่',
  'newReviewReply.body': '{{replier}} ตอบกลับรีวิวของ "{{bite}}"',
  'biteContentRefused.title': 'Bite ของคุณไม่ผ่านการตรวจสอบเนื้อหา',
  'biteContentRefused.bodyReverted':
    'การแก้ไขของคุณขัดต่อแนวทางชุมชนของเรา จึงได้คืนข้อความเดิมแล้ว',
  'biteContentRefused.bodyDeleted':
    'Bite ใหม่ของคุณขัดต่อแนวทางชุมชนของเราและถูกนำออกแล้ว คุณโพสต์ใหม่ด้วยข้อความอื่นได้',
  'weeklyBites.title': '🍽️ Bites ประจำสัปดาห์มาแล้ว 🤩',
  'weeklyBites.bodyOne': 'BiteTribe แชร์ Bite ใหม่ 1 รายการเมื่อสัปดาห์ที่แล้ว',
  'weeklyBites.bodyMany': 'BiteTribe แชร์ Bite ใหม่ {{count}} รายการเมื่อสัปดาห์ที่แล้ว',
  'yearRecap.title': 'ปี {{year}} ของคุณใน Bites พร้อมแล้ว',
  'yearRecap.body': 'ดูว่าคุณกินอะไร และที่ไหน',
  'leaderboard.title': 'อัปเดตกระดานผู้นำ',
  'leaderboard.enteredTop':
    'คุณเข้าสู่ท็อป {{limit}} ที่อันดับ {{rank}} บนกระดานผู้นำแล้ว! 🎉',
  'leaderboard.droppedOut': 'คุณหลุดจากท็อป {{limit}} บนกระดานผู้นำ',
  'leaderboard.climbed': 'คุณขยับขึ้นมาอยู่อันดับ {{rank}} บนกระดานผู้นำ! 🎉',
  'leaderboard.dropped': 'คุณตกลงมาอยู่อันดับ {{rank}} บนกระดานผู้นำ',
  'leaderboard.mostLikedEnteredTop':
    'Bite {{dish}} ของคุณติดอันดับ {{limit}} ที่ถูกใจมากที่สุดที่อันดับ {{rank}}! 🎉',
  'leaderboard.mostLikedDroppedOut':
    'Bite {{dish}} ของคุณหลุดจาก {{limit}} อันดับที่ถูกใจมากที่สุด',
  'leaderboard.mostLikedClimbed':
    'Bite {{dish}} ของคุณขึ้นไปอยู่อันดับ {{rank}} ในรายการที่ถูกใจมากที่สุด! 🎉',
  'leaderboard.mostLikedDropped':
    'Bite {{dish}} ของคุณตกไปอยู่อันดับ {{rank}} ในรายการที่ถูกใจมากที่สุด',
  'weeklyAward.title': '🏆 ผลประจำสัปดาห์',
  'weeklyAward.bodyMostBites': 'ยินดีด้วย คุณจบสัปดาห์นี้ที่อันดับ {{place}} ในกระดานอันดับ!',
  'weeklyAward.bodyMostLiked':
    'ยินดีด้วย Bite ของคุณจบสัปดาห์นี้ที่อันดับ {{place}} ในรายการที่ถูกใจมากที่สุด!',
  'countryBadge.title': '🎉 เหรียญตราประเทศใหม่!',
  'countryBadge.body': 'ยินดีด้วย! คุณปลดล็อกเหรียญตรา {{country}} แล้ว',
  'countryBadge.followerTitle': '🌍 เหรียญตราประเทศใหม่',
  'countryBadge.followerBody': '{{user}} ปลดล็อกเหรียญตรา {{country}} แล้ว',
  'newTableOrder.title': '🔔 ออร์เดอร์ใหม่',
  'newTableOrder.body': 'โต๊ะ {{table}} เพิ่งสั่งอาหาร',
  'newTableOrder.bodyWithoutTable': 'มีโต๊ะเพิ่งสั่งอาหาร',
  'newVersion.title': '🚀 มีเวอร์ชันใหม่แล้ว',
  'newVersion.bodyIos':
    'BiteTribe เวอร์ชันใหม่พร้อมใช้งานบน App Store แล้ว อัปเดตเลยเพื่อไม่พลาดของใหม่',
  'newVersion.bodyAndroid':
    'BiteTribe เวอร์ชันใหม่พร้อมใช้งานบน Google Play แล้ว อัปเดตเลยเพื่อไม่พลาดของใหม่',
  'newUserFollowUp.emailSubject': 'เมนูและนักชิมที่คัดมาเพื่อคุณ',
  'newUserFollowUp.emailIntro':
    'ยินดีต้อนรับสู่ BiteTribe! นี่คือเมนูที่น่าลองและคนที่น่าติดตาม',
  'newUserFollowUp.bitesHeading': 'เมนูที่น่าลอง',
  'newUserFollowUp.peopleHeading': 'นักชิมที่น่าติดตาม',
  'newUserFollowUp.openBite': 'เปิด Bite',
  'newUserFollowUp.openProfile': 'ดูโปรไฟล์',
  'newUserFollowUp.footer': 'คุณได้รับอีเมลนี้เพียงครั้งเดียว เพราะคุณเพิ่งเข้าร่วม BiteTribe',
  'newUserFollowUp.unsubscribeLabel': 'ยกเลิกการรับอีเมลจาก BiteTribe',
  'newUserWeekFollowUp.emailSubject': 'มีอะไรใหม่บน BiteTribe สัปดาห์นี้',
  'newUserWeekFollowUp.emailIntro':
    'ผ่านมาหนึ่งสัปดาห์แล้วตั้งแต่คุณเข้าร่วม BiteTribe นี่คือ Bite ใหม่ที่น่าดู',
  'newUserWeekFollowUp.followingHeading': 'ใหม่จากคนที่คุณติดตาม',
  'newUserWeekFollowUp.moreHeading': 'เมนูอื่นที่น่าลอง',
  'newUserWeekFollowUp.footer':
    'คุณได้รับอีเมลนี้เพียงครั้งเดียว หนึ่งสัปดาห์หลังจากที่คุณเข้าร่วม BiteTribe',
  'newUserMonthFollowUp.emailSubject': 'สิ่งที่คุณพลาดไปบน BiteTribe เดือนนี้',
  'newUserMonthFollowUp.emailIntro':
    'ผ่านมาหนึ่งเดือนแล้วตั้งแต่คุณเข้าร่วม BiteTribe นี่คือ Bite จากช่วงหลายสัปดาห์ที่ผ่านมาที่น่าดู',
  'newUserMonthFollowUp.followingHeading': 'เดือนนี้จากคนที่คุณติดตาม',
  'newUserMonthFollowUp.moreHeading': 'เมนูอื่นที่น่าลอง',
  'newUserMonthFollowUp.footer':
    'คุณได้รับอีเมลนี้เพียงครั้งเดียว หนึ่งเดือนหลังจากที่คุณเข้าร่วม BiteTribe',
  'emailUnsubscribe.title': 'ยกเลิกการรับอีเมลจาก BiteTribe',
  'emailUnsubscribe.confirm':
    'BiteTribe จะหยุดส่งอีเมลแบบนี้ให้คุณ อีเมลเกี่ยวกับบัญชี เช่น อีเมลยืนยัน จะยังคงส่งถึงคุณ',
  'emailUnsubscribe.button': 'ยกเลิกการรับ',
  'emailUnsubscribe.done': 'คุณยกเลิกการรับแล้ว BiteTribe จะไม่ส่งอีเมลแบบนี้ให้คุณอีก',
  'emailUnsubscribe.invalid': 'ลิงก์ยกเลิกการรับนี้ใช้ไม่ได้แล้ว',
};
