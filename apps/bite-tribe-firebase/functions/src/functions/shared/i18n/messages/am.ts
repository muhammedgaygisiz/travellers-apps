import { NotificationMessages } from '../notification-messages';

/** Amharic copy. */
export const am: NotificationMessages = {
  'common.someone': 'አንድ ሰው',
  'emailVerification.subject': 'የBiteTribe ኢሜይል አድራሻዎን ያረጋግጡ',
  'emailVerification.body':
    'የBiteTribe መለያዎ ደኅንነቱ የተጠበቀ ሆኖ እንዲቆይና ስለ መለያዎ አስፈላጊ መልእክቶችን መቀበል እንዲችሉ እባክዎ የኢሜይል አድራሻዎን ያረጋግጡ።',
  'emailVerification.linkLabel': 'የኢሜይል አድራሻ ያረጋግጡ',
  'visitSummary.subject': 'የእርስዎ {{restaurant}} ጉብኝት',
  'visitSummary.heading': 'ያዘዙት',
  'visitSummary.intro': 'በ{{date}} ወደ {{restaurant}} ያደረጉት ጉብኝት ማጠቃለያ ይኸውና።',
  'visitSummary.total': 'ጠቅላላ',
  'visitSummary.settled': 'ምግብ ቤቱ ይህን እንደተከፈለ ምልክት አድርጎታል።',
  'visitSummary.unsettled': 'ምግብ ቤቱ ለዚህ ጉብኝት ምንም ክፍያ አልመዘገበም።',
  'visitSummary.footnote':
    'ይህ የታዘዘውን ማጠቃለያ ነው እንጂ ደረሰኝ አይደለም። ደረሰኝዎን ከምግብ ቤቱ ያገኛሉ።',
  'visitReminder.title': 'ጣፋጭ ነበር?',
  'visitReminder.body': 'የትናንት ምሽቱን ምግብ ወደ Bite ይለውጡት። ፎቶ፣ ደረጃ፣ ተጠናቀቀ።',
  'newBite.title': 'አዲስ Bite',
  'newBite.body': '{{author}} አዲስ Bite ፈጥረዋል',
  'newBite.bodyWithName': '{{author}} አዲስ Bite ፈጥረዋል፦ {{bite}}',
  'newFollower.title': 'አዲስ ተከታይ!',
  'newFollower.body': '{{follower}} አሁን ይከተሉዎታል።',
  'followRequest.title': 'አዲስ የመከተል ጥያቄ',
  'followRequest.body': '{{requester}} ሊከተሉዎት ጠይቀዋል።',
  'followRequestAccepted.title': 'የመከተል ጥያቄዎ ተቀባይነት አግኝቷል',
  'followRequestAccepted.body': '{{owner}} የመከተል ጥያቄዎን ተቀብለዋል።',
  'restaurantFollower.title': 'አዲስ ተከታይ',
  'restaurantFollower.body': '{{restaurant}} አዲስ ተከታይ አግኝቷል።',
  'dietaryLabelDisputed.title': 'አንድ ተመጋቢ የአመጋገብ መለያን ተቃወመ',
  'dietaryLabelDisputed.body':
    'አንድ ተመጋቢ በ{{restaurant}} ላለው {{dish}} የአመጋገብ መለያን ተቃወመ።',
  'dietaryLabelRemoved.title': 'የአመጋገብ መለያ ተወግዷል',
  'dietaryLabelRemoved.body':
    'በ{{restaurant}} ላለው {{dish}} የአመጋገብ መለያ ከተመጋቢዎች ሪፖርት በኋላ ተወግዷል።',
  'biteDietaryLabelDisputed.title': 'ተመጋቢዎች በBiteዎ ላይ ያለን መለያ ይቃወማሉ',
  'biteDietaryLabelDisputed.body':
    'ተመጋቢዎች በ{{dish}} Biteዎ ላይ ያለን የአመጋገብ መለያ ይቃወማሉ። ያቆዩት ወይም ያስወግዱት።',
  'biteTagged.title': 'በBite ውስጥ መለያ ተሰጥቶዎታል',
  'biteTagged.body': '{{creator}} በBite ውስጥ መለያ ሰጥተውዎታል፦ {{bite}}',
  'newLike.title': 'በBite ላይ አዲስ ውዴታ!',
  'newLike.body': '{{liker}} የእርስዎን Bite «{{bite}}» ወደዋል።',
  'newReview.title': 'በBite ላይ አዲስ ግምገማ!',
  'newReview.body': '{{reviewer}} የእርስዎን Bite «{{bite}}» ገምግመዋል።',
  'newReviewReply.title': 'በግምገማ ላይ አዲስ ምላሽ',
  'newReviewReply.body': '{{replier}} «{{bite}}» ላይ ለተሰጠ ግምገማ ምላሽ ሰጥተዋል።',
  'biteContentRefused.title': 'የእርስዎ Bite የይዘት ፍተሻችንን አላለፈም',
  'biteContentRefused.bodyReverted':
    'ያደረጉት ለውጥ የማህበረሰብ መመሪያዎቻችንን ስለሚጥስ የቀድሞው ጽሑፍ ተመልሷል።',
  'biteContentRefused.bodyDeleted':
    'አዲሱ Bite የማህበረሰብ መመሪያዎቻችንን ስለሚጥስ ተወግዷል። በሌላ ጽሑፍ እንደገና መለጠፍ ይችላሉ።',
  'weeklyBites.title': '🍽️ የሳምንቱ ባይትስ ደርሰዋል 🤩',
  'weeklyBites.bodyOne': 'BiteTribe ባለፈው ሳምንት 1 አዲስ Bite አጋርቷል',
  'weeklyBites.bodyMany': 'BiteTribe ባለፈው ሳምንት {{count}} አዲስ ባይትስ አጋርቷል',
  'yearRecap.title': 'የእርስዎ {{year}} በBites ዝግጁ ነው',
  'yearRecap.body': 'ምን እንደበሉና የት እንደበሉ ይመልከቱ',
  'leaderboard.title': 'የመሪዎች ሰሌዳ ተዘምኗል',
  'leaderboard.enteredTop':
    'በመሪዎች ሰሌዳ ላይ በ{{rank}}ኛ ደረጃ ወደ ምርጥ {{limit}} ገብተዋል! 🎉',
  'leaderboard.droppedOut': 'ከመሪዎች ሰሌዳ ምርጥ {{limit}} ውጪ ሆነዋል።',
  'leaderboard.climbed': 'በመሪዎች ሰሌዳ ላይ ወደ {{rank}}ኛ ደረጃ ወጥተዋል! 🎉',
  'leaderboard.dropped': 'በመሪዎች ሰሌዳ ላይ ወደ {{rank}}ኛ ደረጃ ወርደዋል።',
  'leaderboard.mostLikedEnteredTop':
    'የእርስዎ Bite {{dish}} በብዛት በተወደዱት ምርጥ {{limit}} ውስጥ በ#{{rank}} ገብቷል! 🎉',
  'leaderboard.mostLikedDroppedOut':
    'የእርስዎ Bite {{dish}} በብዛት ከተወደዱት ምርጥ {{limit}} ወጥቷል።',
  'leaderboard.mostLikedClimbed':
    'የእርስዎ Bite {{dish}} በብዛት በተወደዱት ዝርዝር ወደ #{{rank}} ከፍ ብሏል! 🎉',
  'leaderboard.mostLikedDropped':
    'የእርስዎ Bite {{dish}} በብዛት በተወደዱት ዝርዝር ወደ #{{rank}} ወርዷል።',
  'weeklyAward.title': '🏆 የሳምንቱ ውጤቶች',
  'weeklyAward.bodyMostBites':
    'እንኳን ደስ አለዎት፣ ሳምንቱን በደረጃ ሰንጠረዡ #{{place}} ሆነው አጠናቀቁ!',
  'weeklyAward.bodyMostLiked':
    'እንኳን ደስ አለዎት፣ የእርስዎ Bite ሳምንቱን በብዛት በተወደዱት #{{place}} ሆኖ አጠናቀቀ!',
  'countryBadge.title': '🎉 አዲስ የአገር ባጅ!',
  'countryBadge.body': 'እንኳን ደስ አለዎት! የ{{country}} ባጅ ከፍተዋል',
  'countryBadge.followerTitle': '🌍 አዲስ የአገር ባጅ',
  'countryBadge.followerBody': '{{user}} የ{{country}} ባጅ ከፍተዋል',
  'newTableOrder.title': '🔔 አዲስ ትዕዛዝ',
  'newTableOrder.body': 'ጠረጴዛ {{table}} አሁን አዘዘ።',
  'newTableOrder.bodyWithoutTable': 'አንድ ጠረጴዛ አሁን አዘዘ።',
  'newVersion.title': '🚀 አዲስ ስሪት ወጥቷል',
  'newVersion.bodyIos': 'አዲሱ የBiteTribe ስሪት በApp Store ላይ ደርሷል። አሁን ያዘምኑት።',
  'newVersion.bodyAndroid':
    'አዲሱ የBiteTribe ስሪት በGoogle Play ላይ ደርሷል። አሁን ያዘምኑት።',
  'newUserFollowUp.emailSubject': 'ለእርስዎ የተመረጡ ምግቦችና የምግብ ወዳጆች',
  'newUserFollowUp.emailIntro':
    'ወደ BiteTribe እንኳን በደህና መጡ! ሊሞክሯቸው የሚገቡ ጥቂት ምግቦችና ሊከተሏቸው የሚገቡ ጥቂት ሰዎች እነሆ።',
  'newUserFollowUp.bitesHeading': 'ሊሞክሯቸው የሚገቡ ምግቦች',
  'newUserFollowUp.peopleHeading': 'ሊከተሏቸው የሚገቡ የምግብ ወዳጆች',
  'newUserFollowUp.openBite': 'Biteን ይክፈቱ',
  'newUserFollowUp.openProfile': 'መገለጫ ይመልከቱ',
  'newUserFollowUp.footer':
    'ይህን ኢሜይል አንድ ጊዜ ብቻ የሚቀበሉት አሁን BiteTribeን ስለተቀላቀሉ ነው።',
  'newUserFollowUp.unsubscribeLabel': 'ከBiteTribe ኢሜይሎች ምዝገባ ይሰርዙ',
  'newUserWeekFollowUp.emailSubject': 'በዚህ ሳምንት በBiteTribe ላይ ያሉ አዳዲስ ነገሮች',
  'newUserWeekFollowUp.emailIntro':
    'BiteTribeን ከተቀላቀሉ አንድ ሳምንት ሆኗል። ሊመለከቷቸው የሚገቡ ጥቂት አዳዲስ Biteዎች እነሆ።',
  'newUserWeekFollowUp.followingHeading': 'ከሚከተሏቸው ሰዎች አዲስ',
  'newUserWeekFollowUp.moreHeading': 'ሊሞክሯቸው የሚገቡ ሌሎች ምግቦች',
  'newUserWeekFollowUp.footer':
    'ይህን ኢሜይል BiteTribeን ከተቀላቀሉ ከአንድ ሳምንት በኋላ አንድ ጊዜ ብቻ ይቀበላሉ።',
  'newUserMonthFollowUp.emailSubject': 'በዚህ ወር በBiteTribe ላይ ያመለጡዎት',
  'newUserMonthFollowUp.emailIntro':
    'BiteTribeን ከተቀላቀሉ አንድ ወር ሆኗል። ካለፉት ሳምንታት ሊመለከቷቸው የሚገቡ ጥቂት Biteዎች እነሆ።',
  'newUserMonthFollowUp.followingHeading': 'በዚህ ወር ከሚከተሏቸው ሰዎች',
  'newUserMonthFollowUp.moreHeading': 'ሊሞክሯቸው የሚገቡ ሌሎች ምግቦች',
  'newUserMonthFollowUp.footer':
    'ይህን ኢሜይል BiteTribeን ከተቀላቀሉ ከአንድ ወር በኋላ አንድ ጊዜ ብቻ ይቀበላሉ።',
  'emailUnsubscribe.title': 'ከBiteTribe ኢሜይሎች ምዝገባ ይሰርዙ',
  'emailUnsubscribe.confirm':
    'BiteTribe እንደዚህ ያሉ ኢሜይሎችን ከእንግዲህ አይልክልዎትም። እንደ ማረጋገጫ ያሉ የመለያ ኢሜይሎች መድረሳቸውን ይቀጥላሉ።',
  'emailUnsubscribe.button': 'ምዝገባ ይሰርዙ',
  'emailUnsubscribe.done':
    'ምዝገባዎ ተሰርዟል። BiteTribe እንደዚህ ያሉ ኢሜይሎችን ዳግም አይልክልዎትም።',
  'emailUnsubscribe.invalid': 'ይህ የምዝገባ መሰረዣ አገናኝ ከእንግዲህ የሚሰራ አይደለም።',
};
