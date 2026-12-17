import { NotificationMessages } from '../notification-messages';

/** Arabic copy. */
export const ar: NotificationMessages = {
  'common.someone': 'شخص ما',
  'emailVerification.subject': 'تأكيد عنوان بريدك الإلكتروني في BiteTribe',
  'emailVerification.body':
    'يُرجى تأكيد عنوان بريدك الإلكتروني ليبقى حسابك في BiteTribe آمنًا وتصلك الرسائل المهمة المتعلقة به.',
  'emailVerification.linkLabel': 'تأكيد عنوان البريد الإلكتروني',
  'visitSummary.subject': 'زيارتك إلى {{restaurant}}',
  'visitSummary.heading': 'ما طلبته',
  'visitSummary.intro': 'إليك ملخص زيارتك إلى {{restaurant}} في {{date}}.',
  'visitSummary.total': 'الإجمالي',
  'visitSummary.settled': 'سجّل المطعم هذا كمدفوع.',
  'visitSummary.unsettled': 'لم يسجّل المطعم أي دفعة لهذه الزيارة.',
  'visitSummary.footnote':
    'هذا ملخص لما تم طلبه وليس إيصالاً. إيصالك يصدر من المطعم.',
  'visitReminder.title': 'هل كان لذيذًا؟',
  'visitReminder.body':
    'يمكن تحويل طبق الليلة الماضية إلى Bite. صورة، تقييم، انتهى.',
  'newBite.title': 'Bite جديد',
  'newBite.body': 'Bite جديد من {{author}}',
  'newBite.bodyWithName': 'Bite جديد من {{author}}: {{bite}}',
  'newFollower.title': 'متابعة جديدة!',
  'newFollower.body': 'متابعة جديدة من {{follower}}.',
  'followRequest.title': 'طلب متابعة جديد',
  'followRequest.body': 'طلب متابعة جديد من {{requester}}.',
  'followRequestAccepted.title': 'تم قبول طلب المتابعة',
  'followRequestAccepted.body': 'تم قبول طلبك لمتابعة {{owner}}.',
  'restaurantFollower.title': 'متابِع جديد',
  'restaurantFollower.body': 'لدى {{restaurant}} متابِع جديد.',
  'dietaryLabelDisputed.title': 'أحد الزبائن يعترض على ملصق غذائي',
  'dietaryLabelDisputed.body':
    'أحد الزبائن يعترض على ملصق غذائي لطبق {{dish}} في {{restaurant}}.',
  'dietaryLabelRemoved.title': 'تمت إزالة ملصق غذائي',
  'dietaryLabelRemoved.body':
    'تمت إزالة ملصق غذائي لطبق {{dish}} في {{restaurant}} بعد بلاغات الزبائن.',
  'biteDietaryLabelDisputed.title': 'الزبائن يعترضون على ملصق في Bite الخاص بك',
  'biteDietaryLabelDisputed.body':
    'الزبائن يعترضون على ملصق غذائي في Bite {{dish}} الخاص بك. أبقِه أو أزله.',
  'biteTagged.title': 'تمت الإشارة إليك في Bite',
  'biteTagged.body': 'أشار {{creator}} إليك في Bite: {{bite}}',
  'newLike.title': 'إعجاب جديد على Bite الخاص بك!',
  'newLike.body': 'إعجاب من {{liker}} بـ Bite «{{bite}}» الخاص بك.',
  'newReview.title': 'مراجعة جديدة على Bite الخاص بك!',
  'newReview.body':
    'مراجعة جديدة من {{reviewer}} على Bite «{{bite}}» الخاص بك.',
  'newReviewReply.title': 'رد جديد على مراجعة',
  'newReviewReply.body': 'رد جديد من {{replier}} على مراجعة لـ «{{bite}}».',
  'biteContentRefused.title': 'لم يجتز Bite الخاص بك فحص المحتوى',
  'biteContentRefused.bodyReverted':
    'تعديلك يخالف إرشادات المجتمع، لذلك تمت استعادة النص السابق.',
  'biteContentRefused.bodyDeleted':
    'Bite الجديد الخاص بك يخالف إرشادات المجتمع وتمت إزالته. يمكنك نشره مجددًا بنص مختلف.',
  'weeklyBites.title': '🍽️ قضمات الأسبوع وصلت 🤩',
  'weeklyBites.bodyOne': 'شاركت BiteTribe قضمة جديدة واحدة الأسبوع الماضي',
  'weeklyBites.bodyMany': 'شاركت BiteTribe {{count}} قضمة جديدة الأسبوع الماضي',
  'yearRecap.title': 'عامك {{year}} في Bites جاهز',
  'yearRecap.body': 'ما تناولته وأين',
  'leaderboard.title': 'تحديث لوحة المتصدرين',
  'leaderboard.enteredTop':
    'لقد دخلت أفضل {{limit}} في المركز {{rank}} على لوحة المتصدرين! 🎉',
  'leaderboard.droppedOut': 'لقد خرجت من أفضل {{limit}} على لوحة المتصدرين.',
  'leaderboard.climbed': 'لقد صعدت إلى المركز {{rank}} على لوحة المتصدرين! 🎉',
  'leaderboard.dropped': 'لقد نزلت إلى المركز {{rank}} على لوحة المتصدرين.',
  'leaderboard.mostLikedEnteredTop':
    'دخلت Bite {{dish}} الخاصة بك أفضل {{limit}} الأكثر إعجابًا في المركز {{rank}}! 🎉',
  'leaderboard.mostLikedDroppedOut':
    'خرجت Bite {{dish}} الخاصة بك من أفضل {{limit}} الأكثر إعجابًا.',
  'leaderboard.mostLikedClimbed':
    'صعدت Bite {{dish}} الخاصة بك إلى المركز {{rank}} في قائمة الأكثر إعجابًا! 🎉',
  'leaderboard.mostLikedDropped':
    'نزلت Bite {{dish}} الخاصة بك إلى المركز {{rank}} في قائمة الأكثر إعجابًا.',
  'weeklyAward.title': '🏆 نتائج الأسبوع',
  'weeklyAward.bodyMostBites':
    'تهانينا، أنهيت الأسبوع في المركز {{place}} على لوحة المتصدرين!',
  'weeklyAward.bodyMostLiked':
    'تهانينا، أنهت Bite الخاصة بك الأسبوع في المركز {{place}} في قائمة الأكثر إعجابًا!',
  'countryBadge.title': '🎉 شارة دولة جديدة!',
  'countryBadge.body': 'تهانينا! لقد فتحت شارة {{country}}',
  'countryBadge.followerTitle': '🌍 شارة دولة جديدة',
  'countryBadge.followerBody': 'شارة {{country}} الجديدة لـ {{user}}',
  'newTableOrder.title': '🔔 طلب جديد',
  'newTableOrder.body': 'الطاولة {{table}} أرسلت طلبًا الآن.',
  'newTableOrder.bodyWithoutTable': 'إحدى الطاولات أرسلت طلبًا الآن.',
  'newVersion.title': '🚀 يتوفر إصدار جديد',
  'newVersion.bodyIos':
    'إصدار جديد من BiteTribe متاح الآن في App Store. يُرجى تحديث التطبيق للحصول على أحدث المزايا.',
  'newVersion.bodyAndroid':
    'إصدار جديد من BiteTribe متاح الآن على Google Play. يُرجى تحديث التطبيق للحصول على أحدث المزايا.',
  'newUserFollowUp.emailSubject': 'أطباق وأشخاص اخترناهم لك',
  'newUserFollowUp.emailIntro':
    'مرحبًا بك في BiteTribe! إليك بعض الأطباق التي تستحق التجربة وبعض الأشخاص الذين تستحق متابعتهم.',
  'newUserFollowUp.bitesHeading': 'أطباق تستحق التجربة',
  'newUserFollowUp.peopleHeading': 'أشخاص تستحق متابعتهم',
  'newUserFollowUp.openBite': 'فتح الـ Bite',
  'newUserFollowUp.openProfile': 'عرض الملف الشخصي',
  'newUserFollowUp.footer':
    'تصلك هذه الرسالة مرة واحدة فقط لأنك انضممت للتو إلى BiteTribe.',
  'newUserFollowUp.unsubscribeLabel': 'إلغاء الاشتراك في رسائل BiteTribe',
  'newUserWeekFollowUp.emailSubject': 'الجديد هذا الأسبوع على BiteTribe',
  'newUserWeekFollowUp.emailIntro':
    'مضى أسبوع على انضمامك إلى BiteTribe. إليك بعض الـ Bites الجديدة التي تستحق النظر.',
  'newUserWeekFollowUp.followingHeading': 'جديد من الأشخاص الذين تتابعهم',
  'newUserWeekFollowUp.moreHeading': 'أطباق أخرى تستحق التجربة',
  'newUserWeekFollowUp.footer':
    'تصلك هذه الرسالة مرة واحدة فقط، بعد أسبوع من انضمامك إلى BiteTribe.',
  'newUserMonthFollowUp.emailSubject': 'ما فاتك هذا الشهر على BiteTribe',
  'newUserMonthFollowUp.emailIntro':
    'مضى شهر على انضمامك إلى BiteTribe. إليك بعض الـ Bites من الأسابيع الماضية التي تستحق النظر.',
  'newUserMonthFollowUp.followingHeading': 'هذا الشهر من الأشخاص الذين تتابعهم',
  'newUserMonthFollowUp.moreHeading': 'أطباق أخرى تستحق التجربة',
  'newUserMonthFollowUp.footer':
    'تصلك هذه الرسالة مرة واحدة فقط، بعد شهر من انضمامك إلى BiteTribe.',
  'emailUnsubscribe.title': 'إلغاء الاشتراك في رسائل BiteTribe',
  'emailUnsubscribe.confirm':
    'لن يرسل لك BiteTribe رسائل مثل هذه بعد الآن. ستستمر رسائل الحساب، مثل رسالة التحقق، في الوصول.',
  'emailUnsubscribe.button': 'إلغاء الاشتراك',
  'emailUnsubscribe.done':
    'تم إلغاء اشتراكك. لن يرسل لك BiteTribe رسائل مثل هذه مرة أخرى.',
  'emailUnsubscribe.invalid': 'رابط إلغاء الاشتراك هذا لم يعد صالحًا.',
};
