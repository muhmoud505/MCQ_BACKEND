const calculateNextReview=(question,rating)=>{
    let {interval,easeFactor,repetition } = question ;
    if(rating===1){
        easeFactor = Math.max(1.3,easeFactor-0.2);
        repetition=0;
        interval=1;
    }else if(rating===2){//hard
       easeFactor= Math.max(1.3,easeFactor-0.15);
       interval=interval===0?1:Math.round(interval*1.2);
       repetition+=1;
    }else if(rating===3){//good
       repetition+=1;
       if(repetition===1) interval=1;
       else if(repetition===2) interval=6;
       else interval=Math.round(interval*easeFactor);
    }else if(rating===4){//easy
       easeFactor+=0.15;
       repetition+=1;
       if(repetition===1) interval=4;
       else interval=Math.round(interval*easeFactor*1.3);
    }
    const dueDate = new Date();
    dueDate.setDate(dueDate.getDate() + interval);
    return {
        interval,
        easeFactor,
        repetition,
        dueDate,
        lastReviewed: new Date()
    };
}
module.exports = { calculateNextReview };
