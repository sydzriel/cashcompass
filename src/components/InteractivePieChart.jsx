import React from 'react';
import { StyleSheet, Text, TouchableOpacity, useWindowDimensions, View } from 'react-native';
import Svg, { Circle, G, Path } from 'react-native-svg';
import { formatRM } from '../utils/formatCurrency';

function polarToCartesian(cx, cy, radius, angleInDegrees) {
  const angleInRadians = ((angleInDegrees - 90) * Math.PI) / 180.0;
  return {
    x: cx + radius * Math.cos(angleInRadians),
    y: cy + radius * Math.sin(angleInRadians),
  };
}

function createDonutSlicePath(cx, cy, outerRadius, innerRadius, startAngle, endAngle) {
  const outerStart = polarToCartesian(cx, cy, outerRadius, startAngle);
  const outerEnd = polarToCartesian(cx, cy, outerRadius, endAngle);
  const innerEnd = polarToCartesian(cx, cy, innerRadius, endAngle);
  const innerStart = polarToCartesian(cx, cy, innerRadius, startAngle);

  const largeArcFlag = endAngle - startAngle <= 180 ? '0' : '1';

  return [
    'M', outerStart.x, outerStart.y,
    'A', outerRadius, outerRadius, 0, largeArcFlag, 1, outerEnd.x, outerEnd.y,
    'L', innerEnd.x, innerEnd.y,
    'A', innerRadius, innerRadius, 0, largeArcFlag, 0, innerStart.x, innerStart.y,
    'Z',
  ].join(' ');
}

export default function InteractivePieChart({
  data = [],
  total = 0,
  size: sizeProp,
  innerRadiusRatio = 0.62,
  selectedName = null,
  onSelectCategory,
  centerLabel = 'Total',
  centerSubLabel = '',
  accentColor = '#0D0E15',
  compact = false,
}) {
  const { width } = useWindowDimensions();
  const defaultSize = compact ? 116 : Math.min(206, Math.max(168, width - 160));
  const size = sizeProp || defaultSize;

  const pad = compact ? 4 : 8;
  const center = size / 2;
  const baseOuterRadius = size / 2 - pad;
  const innerRadius = baseOuterRadius * innerRadiusRatio;

  const validSlices = data.filter((item) => item.amount > 0);
  const computedTotal =
    total > 0 ? total : validSlices.reduce((sum, item) => sum + item.amount, 0);

  const selectedItem = selectedName
    ? validSlices.find((item) => item.name === selectedName) || null
    : null;

  const displayLabel = selectedItem ? selectedItem.name : centerLabel;
  const displayAmount = selectedItem ? selectedItem.amount : computedTotal;
  const displaySub = selectedItem
    ? `${selectedItem.percentage}%${selectedItem.count ? ` • ${selectedItem.count}` : ''}`
    : centerSubLabel;
  const displayColor = selectedItem ? selectedItem.color : accentColor;

  if (computedTotal <= 0 || validSlices.length === 0) {
    return (
      <View style={[styles.container, { width: size, height: size }]}>
        <Svg width={size} height={size} viewBox={`0 0 ${size} ${size}`}>
          <Circle
            cx={center}
            cy={center}
            r={(baseOuterRadius + innerRadius) / 2}
            stroke="#F1F5F9"
            strokeWidth={baseOuterRadius - innerRadius}
            fill="none"
          />
        </Svg>
        <View style={[styles.centerOverlay, { width: innerRadius * 1.85 }]} pointerEvents="none">
          <Text style={[styles.centerLabel, compact && styles.centerLabelCompact]} numberOfLines={1}>
            {centerLabel}
          </Text>
          <Text style={[styles.centerAmount, compact && styles.centerAmountCompact, { color: '#666666' }]}>
            {formatRM(0)}
          </Text>
        </View>
      </View>
    );
  }

  const slices = validSlices.reduce((acc, item) => {
    const angle = (item.amount / computedTotal) * 360;
    const prevEnd = acc.length > 0 ? acc[acc.length - 1].endAngle : 0;
    acc.push({
      ...item,
      startAngle: prevEnd,
      endAngle: prevEnd + angle,
    });
    return acc;
  }, []);

  const handleSlicePress = (item) => {
    if (!onSelectCategory) return;
    if (selectedName === item.name) {
      onSelectCategory(null);
    } else {
      onSelectCategory(item);
    }
  };

  return (
    <View style={[styles.container, { width: size, height: size }]}>
      <Svg width={size} height={size} viewBox={`0 0 ${size} ${size}`}>
        <G>
          {slices.length === 1 ? (
            <Circle
              cx={center}
              cy={center}
              r={(baseOuterRadius + innerRadius) / 2}
              stroke={slices[0].color}
              strokeWidth={
                (selectedName === slices[0].name ? baseOuterRadius + 4 : baseOuterRadius) -
                innerRadius
              }
              fill="none"
              onPress={() => handleSlicePress(slices[0])}
            />
          ) : (
            slices.map((slice) => {
              const isSelected = selectedName === slice.name;
              const hasSelection = Boolean(selectedName);
              const outerR = isSelected ? baseOuterRadius + (compact ? 3 : 5) : baseOuterRadius;
              const d = createDonutSlicePath(
                center,
                center,
                outerR,
                innerRadius,
                slice.startAngle,
                slice.endAngle
              );
              return (
                <Path
                  key={slice.name}
                  d={d}
                  fill={slice.color}
                  fillOpacity={hasSelection && !isSelected ? 0.35 : 1}
                  stroke="#FFFFFF"
                  strokeWidth={2}
                  onPress={() => handleSlicePress(slice)}
                />
              );
            })
          )}
        </G>
      </Svg>

      <TouchableOpacity
        activeOpacity={0.8}
        disabled={!selectedItem || !onSelectCategory}
        onPress={() => onSelectCategory && onSelectCategory(null)}
        style={[
          styles.centerOverlay,
          {
            width: innerRadius * 1.75,
            height: innerRadius * 1.75,
            borderRadius: innerRadius,
          },
        ]}
      >
        <Text
          style={[styles.centerLabel, compact && styles.centerLabelCompact]}
          numberOfLines={1}
        >
          {displayLabel}
        </Text>
        <Text
          style={[
            styles.centerAmount,
            compact && styles.centerAmountCompact,
            { color: displayColor },
          ]}
          numberOfLines={1}
          adjustsFontSizeToFit
        >
          {formatRM(displayAmount)}
        </Text>
        {!!displaySub && (
          <Text
            style={[styles.centerSub, compact && styles.centerSubCompact]}
            numberOfLines={1}
          >
            {displaySub}
          </Text>
        )}
      </TouchableOpacity>
    </View>
  );
}

const styles = StyleSheet.create({
  container: {
    justifyContent: 'center',
    alignItems: 'center',
    position: 'relative',
  },
  centerOverlay: {
    position: 'absolute',
    justifyContent: 'center',
    alignItems: 'center',
    paddingHorizontal: 6,
  },
  centerLabel: {
    fontSize: 11,
    fontWeight: '600',
    color: '#666666',
    textAlign: 'center',
  },
  centerLabelCompact: {
    fontSize: 10,
  },
  centerAmount: {
    fontSize: 20,
    fontWeight: '800',
    color: '#0D0E15',
    marginTop: 1,
    textAlign: 'center',
    fontVariant: ['tabular-nums'],
  },
  centerAmountCompact: {
    fontSize: 15,
  },
  centerSub: {
    fontSize: 11,
    fontWeight: '600',
    color: '#666666',
    marginTop: 2,
    textAlign: 'center',
  },
  centerSubCompact: {
    fontSize: 10,
  },
});
