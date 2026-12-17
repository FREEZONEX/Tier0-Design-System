'use client';
import { createContext } from 'react';

/** 嵌入式宿主给弹层提供相同的主题作用域；Dashboard 继续使用 Radix 默认挂载点。 */
export const PortalHost = createContext<HTMLElement | undefined>(undefined);
