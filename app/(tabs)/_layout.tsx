import { Tabs } from 'expo-router';
import { Text } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { COLORS } from '../../src/theme';
const icons: Record<string,string> = { index:'⌂', food:'◉', activity:'↗', prep:'▣', progress:'⌁' };
export default function TabLayout() {
  const insets = useSafeAreaInsets();
  return <Tabs screenOptions={({route})=>({headerShown:false,tabBarActiveTintColor:COLORS.green,tabBarInactiveTintColor:COLORS.muted,tabBarStyle:{backgroundColor:COLORS.card,borderTopColor:COLORS.line,height:72+insets.bottom,paddingTop:9,paddingBottom:10+insets.bottom},tabBarLabelStyle:{fontSize:10,fontWeight:'600'},tabBarIcon:({color})=><Text style={{fontSize:21,color}}>{icons[route.name]??'•'}</Text>})}><Tabs.Screen name="index" options={{title:'Today',tabBarButtonTestID:'tab-today'}}/><Tabs.Screen name="food" options={{title:'Food',tabBarButtonTestID:'tab-food'}}/><Tabs.Screen name="activity" options={{title:'Activity',tabBarButtonTestID:'tab-activity'}}/><Tabs.Screen name="prep" options={{title:'Prep',tabBarButtonTestID:'tab-prep'}}/><Tabs.Screen name="progress" options={{title:'Progress',tabBarButtonTestID:'tab-progress'}}/></Tabs>;
}