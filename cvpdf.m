// Offline PDF typesetter for PaperList. Receives only the CV model on stdin.
#import <AppKit/AppKit.h>
#import <CoreText/CoreText.h>

static const CGFloat margin = 72, width = 468, top = 720;

static NSColor *ink(NSString *hex) {
    unsigned rgb = (unsigned)strtoul(hex.UTF8String, NULL, 16);
    return [NSColor colorWithSRGBRed:((rgb >> 16) & 255) / 255.0
                              green:((rgb >> 8) & 255) / 255.0
                               blue:(rgb & 255) / 255.0 alpha:1];
}

static NSAttributedString *typeset(NSDictionary *block, NSArray *style) {
    NSMutableAttributedString *result = [[NSMutableAttributedString alloc] init];
    for (NSDictionary *run in block[@"runs"]) {
        BOOL bold = [style[1] boolValue] || [run[@"bold"] boolValue];
        CGFloat size = [style[0] doubleValue];
        NSFont *font = [NSFont fontWithName:bold?@"TimesNewRomanPS-BoldMT":@"TimesNewRomanPSMT" size:size];
        NSColor *color = ink(run[@"url"] ? @"932F55" : style[2]);
        NSDictionary *attrs = @{NSFontAttributeName:font ?: [NSFont systemFontOfSize:size],
                                NSForegroundColorAttributeName:color};
        [result appendAttributedString:[[NSAttributedString alloc] initWithString:run[@"text"] attributes:attrs]];
    }
    return result;
}

static void page(CGContextRef pdf, int number) {
    if (number>1) CGPDFContextEndPage(pdf);
    CGPDFContextBeginPage(pdf,NULL);
    CGContextSetTextMatrix(pdf,CGAffineTransformIdentity);
    NSAttributedString *label = [[NSAttributedString alloc]
        initWithString:[NSString stringWithFormat:@"%d",number]
        attributes:@{NSFontAttributeName:[NSFont systemFontOfSize:10],NSForegroundColorAttributeName:ink(@"666876")}];
    CTLineRef line = CTLineCreateWithAttributedString((__bridge CFAttributedStringRef)label);
    CGContextSetTextPosition(pdf,306-CTLineGetTypographicBounds(line,NULL,NULL,NULL)/2,36);
    CTLineDraw(line,pdf);
    CFRelease(line);
}

// Keep section headings with the following entry and compact references on one page.
static BOOL drawGroup(CGContextRef pdf, NSArray *group, NSDictionary *styles, int *number, CGFloat *cursor) {
    NSMutableArray *lines = [NSMutableArray array];
    CGFloat height = 0;
    for (NSDictionary *block in group) {
        NSArray *style = styles[block[@"style"]];
        NSAttributedString *text = typeset(block,style);
        NSDictionary *last = [block[@"runs"] lastObject];
        NSString *url = last[@"url"];
        CFIndex linkStart = (CFIndex)text.length - [last[@"text"] length];
        CTTypesetterRef setter = CTTypesetterCreateWithAttributedString((__bridge CFAttributedStringRef)text);
        for (CFIndex pos=0;pos<(CFIndex)text.length;) {
            CFIndex length = CTTypesetterSuggestLineBreak(setter,pos,width);
            if (length<1) { CFRelease(setter);return NO; }
            CTLineRef line = CTTypesetterCreateLine(setter,CFRangeMake(pos,length));
            CGFloat up, down, leading;
            CTLineGetTypographicBounds(line,&up,&down,&leading);
            CGFloat before = pos == 0 ? [style[3] doubleValue] : 0;
            CGFloat after = pos+length == (CFIndex)text.length ? [style[4] doubleValue] : 0;
            CGFloat h = MAX(ceil([style[0] doubleValue]*1.39),ceil(up+down));
            CGFloat offset = url && pos+length>linkStart ? CTLineGetOffsetForStringIndex(line, MAX(pos,linkStart), NULL) : -1;
            [lines addObject:@[CFBridgingRelease(line),@(before),@(after),@(h),@(up),url?:@"",@(offset)]];
            height += before + h + after;
            pos += length;
        }
        CFRelease(setter);
    }
    if (height<=top-margin && height>*cursor-margin && *cursor<top) {
        page(pdf,++*number);
        *cursor = top;
    }
    for (NSArray *row in lines) {
        CTLineRef line = (__bridge CTLineRef)row[0];
        CGFloat h=[row[3] doubleValue], before=[row[1] doubleValue];
        if (*cursor-before-h < margin) {
            page(pdf,++*number);
            *cursor = top;
        }
        if (*cursor<top) *cursor -= before;
        CGContextSetTextPosition(pdf,margin,*cursor-[row[4] doubleValue]);
        CTLineDraw(line,pdf);
        CGFloat x=[row[6] doubleValue];
        if (x>=0) {
            NSURL *url=[NSURL URLWithString:row[5]];
            CGFloat end=CTLineGetTypographicBounds(line,NULL,NULL,NULL);
            if ([url.scheme isEqualToString:@"https"] && end>x)
                CGPDFContextSetURLForRect(pdf,(__bridge CFURLRef)url,CGRectMake(margin+x,*cursor-h,end-x,h));
        }
        *cursor -= h+[row[2] doubleValue];
    }
    return YES;
}

int main(void) {
    @autoreleasepool {
        NSData *data = [[NSFileHandle fileHandleWithStandardInput] readDataToEndOfFile];
        NSDictionary *model = [NSJSONSerialization JSONObjectWithData:data options:0 error:nil];
        if (![model[@"blocks"] count]) return 1;
        NSMutableData *out = [NSMutableData data];
        CGDataConsumerRef sink = CGDataConsumerCreateWithCFData((__bridge CFMutableDataRef)out);
        CGRect bounds = CGRectMake(0,0,612,792);
        CGContextRef pdf = CGPDFContextCreate(sink,&bounds,NULL);
        CGDataConsumerRelease(sink);
        if (!pdf) return 2;
        int number=1;
        CGFloat cursor=top;
        page(pdf,number);
        NSMutableArray *group = [NSMutableArray array];
        for (NSDictionary *block in model[@"blocks"]) {
            [group addObject:block];
            if (![block[@"keep"] boolValue] || block==[model[@"blocks"] lastObject]) {
                @autoreleasepool {
                    if (!drawGroup(pdf,group,model[@"styles"],&number,&cursor)) return 3;
                    [group removeAllObjects];
                }
            }
        }
        CGPDFContextEndPage(pdf);
        CGPDFContextClose(pdf);
        CGContextRelease(pdf);
        [[NSFileHandle fileHandleWithStandardOutput] writeData:out];
    }
    return 0;
}
